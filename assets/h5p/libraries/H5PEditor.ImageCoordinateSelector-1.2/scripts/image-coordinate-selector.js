/**
 * ImageCoordinateSelector widget module
 *
 * @param {H5P.jQuery} $
 */
H5PEditor.widgets.imageCoordinateSelector = H5PEditor.ImageCoordinateSelector = (function ($) {

  /**
   * Creates an image coordinate selector.
   *
   * @class H5PEditor.ImageCoordinateSelector
   *
   * @param {Object} parent
   * @param {Object} field
   * @param {Object} params
   * @param {function} setValue
   *
   * @throws {Error} If no image field is found
   */
  function ImageCoordinateSelector(parent, field, params, setValue) {
    var self = this;

    this.parent = parent;
    this.field = field;
    this.params = params;
    this.setValue = setValue;
    this.legacyPositioning = false;
    if (params && params.legacyPositioning === true) {
      this.legacyPositioning = true;
    }

    this.imageField = H5PEditor.findField(this.field.imageFieldPath, this.parent);

    if (this.imageField === undefined) {
      throw new Error('I need an image field to do my job');
    }

    var resizeText = H5PEditor.t('H5PEditor.ImageCoordinateSelector', 'resize');

    self.$container = $(H5PEditor.createFieldMarkup(this.field,
      '<div class="image-coordinate-selector">' +
        '<div class="image-coordinate-hotspot"></div>' +
      '</div>' +
      '<button aria-label="' + resizeText + '" ' +
              'title="' + resizeText + '" ' +
              'class="image-coordinate-resizer fa fa-search-plus"' +
      '></button>')
    ).addClass('no-image');

    self.$imgContainer = self.$container.find('.image-coordinate-selector').click(function (event) {
      var $this = $(this);
      var offset = $this.offset();
      var x = event.pageX - offset.left;
      var y = event.pageY - offset.top;

      var xInPercent = self.fixPercent((x / $this.width()) * 100);
      var yInPercent = self.fixPercent((y / $this.height()) * 100);

      // We don't use legacy positioning for new clicks
      self.legacyPositioning = false; 

      // Save the value
      self.saveCoordinate(xInPercent, yInPercent);
    });

    self.$imgContainer.on('transitionend', function () {
      if (self.$imgContainer.hasClass('image-coordinate-wider')) {
        self.$imgContainer.addClass('transition-complete');
      }
      else {
        self.$imgContainer.removeClass('transition-complete');
      }
    });

    self.$container.find('.image-coordinate-resizer').click(function () {
      var $this = $(this);
      if (self.$imgContainer.hasClass('image-coordinate-wider')) {
        $this.addClass('fa-search-plus');
        $this.removeClass('fa-search-minus');
        self.$imgContainer.removeClass('image-coordinate-wider');
      }
      else {
        $this.removeClass('fa-search-plus');
        $this.addClass('fa-search-minus');
        self.$imgContainer.addClass('image-coordinate-wider');
      }
    });

    self.$hotspot = self.$container.find('.image-coordinate-hotspot');

    // H5PEditor.followField() does not work for the first element in list.
    // At least not the way it is used in Image Hotspots. Therefore using changes
    // array directly (and also watching nested library child fields for Image / PDFViewer).
    this.boundChildFields = [];

    var syncFromImageField = function () {
      self.bindNestedLibraryChildren();
      self.updateFromFieldParams(self.imageField.params);
    };

    if (Array.isArray(this.imageField.changes)) {
      this.imageField.changes.push(syncFromImageField);
    }

    syncFromImageField();

    // If params not set, use default values:
    if (params === undefined || params.x === undefined || params.y === undefined) {
      this.saveCoordinate(50, 50);
    }
    else {
      self.updateHotspot(self.params.x, self.params.y);
    }
  }

  /**
   * Subscribe to child fields inside nested library widgets (H5P.Image / H5P.PDFViewer)
   * so uploading a new image/PDF or changing pageNumber updates the coordinate selector live.
   */
  ImageCoordinateSelector.prototype.bindNestedLibraryChildren = function () {
    var self = this;
    if (!this.imageField || !Array.isArray(this.imageField.children)) {
      return;
    }
    this.imageField.children.forEach(function (child) {
      if (!child || !child.field || self.boundChildFields.indexOf(child) !== -1) {
        return;
      }
      var name = child.field.name;
      if (name === 'file' || name === 'pdfFile' || name === 'pageNumber') {
        self.boundChildFields.push(child);
        if (Array.isArray(child.changes)) {
          child.changes.push(function () {
            self.updateFromFieldParams(self.imageField.params);
          });
        } else if (child.$input && typeof child.$input.on === 'function') {
          child.$input.on('change input', function () {
            setTimeout(function () {
              self.updateFromFieldParams(self.imageField.params);
            }, 0);
          });
        }
      }
    });
  };

  /**
   * Extract image or PDF source from direct image fields or nested H5P.Image / H5P.PDFViewer params.
   *
   * @param {Object} fieldParams
   * @returns {Object|null}
   */
  ImageCoordinateSelector.resolveMediaSource = function (fieldParams) {
    if (!fieldParams || typeof fieldParams !== 'object') {
      return null;
    }
    if (fieldParams.path) {
      return { type: 'image', path: fieldParams.path };
    }
    var nested = fieldParams.params;
    if (nested && nested.file && nested.file.path) {
      return { type: 'image', path: nested.file.path };
    }
    if (fieldParams.file && fieldParams.file.path) {
      return { type: 'image', path: fieldParams.file.path };
    }
    if (nested && nested.pdfFile && nested.pdfFile.path) {
      return {
        type: 'pdf',
        path: nested.pdfFile.path,
        pageNumber: parseInt(nested.pageNumber, 10) || 1
      };
    }
    if (fieldParams.pdfFile && fieldParams.pdfFile.path) {
      return {
        type: 'pdf',
        path: fieldParams.pdfFile.path,
        pageNumber: parseInt(fieldParams.pageNumber, 10) || 1
      };
    }
    return null;
  };

  /**
   * Update the coordinate selector background from the resolved field params.
   *
   * @param {Object} fieldParams
   */
  ImageCoordinateSelector.prototype.updateFromFieldParams = function (fieldParams) {
    var source = ImageCoordinateSelector.resolveMediaSource(fieldParams);
    if (!source) {
      this.imgPath = null;
      this.clearImage();
      return;
    }
    if (source.type === 'pdf') {
      this.updatePdf(source.path, source.pageNumber);
    } else {
      this.updateImage(source.path);
    }
  };

  /**
   * Render a PDF slide page as a preview image inside the coordinate selector.
   *
   * @param {string} path
   * @param {number} pageNumber
   */
  ImageCoordinateSelector.prototype.updatePdf = function (path, pageNumber) {
    var self = this;
    var key = 'pdf:' + path + '#page=' + (pageNumber || 1);
    if (this.imgPath === key) {
      return;
    }
    this.imgPath = key;
    this.clearImage();

    var pdfUrl = H5P.getPath(path, H5PEditor.contentId);
    if (H5P && H5P.PDFViewer && typeof H5P.PDFViewer.renderPageToDataUrl === 'function') {
      H5P.PDFViewer.renderPageToDataUrl(pdfUrl, pageNumber || 1, 800).then(function (result) {
        if (self.imgPath !== key) {
          return;
        }
        self.$imgContainer.find('img').remove();
        self.$imgContainer.append('<img src="' + result.dataUrl + '" alt="">');
        self.$container.removeClass('no-image');
      }).catch(function (err) {
        console.warn('ImageCoordinateSelector: Failed to render PDF preview:', err);
      });
    } else {
      console.warn('ImageCoordinateSelector: H5P.PDFViewer is not loaded for PDF preview');
    }
  };

  /**
   * Append the field to the wrapper.
   *
   * @param {H5P.jQuery} $wrapper
   */
  ImageCoordinateSelector.prototype.appendTo = function ($wrapper) {
    this.$container.appendTo($wrapper);
  };

  /**
   * Save coordinates
   *
   * @param {Number} x Value in percent
   * @param {Number} y Value in percent
   */
  ImageCoordinateSelector.prototype.saveCoordinate = function (x, y) {
    // Save the value
    this.params = {x: x, y: y};
    if (self.legacyPositioning === true) {
      this.params.legacyPositioning = true;
    }
    this.setValue(this.field, this.params);

    // Set visual element
    this.updateHotspot(x, y);
  };

  /**
   * Update image
   *
   * @param {String} path Image path
   */
  ImageCoordinateSelector.prototype.updateImage = function (path) {
    if (this.imgPath === path) {
      return;
    }
    this.imgPath = path;

    // Remove image if present
    this.clearImage();
    // Create image
    this.$imgContainer.append('<img src="' + H5P.getPath(path, H5PEditor.contentId) + '">');
    this.$container.removeClass('no-image');
  };

  /**
   * Remove image
   */
  ImageCoordinateSelector.prototype.clearImage = function () {
    this.$imgContainer.find('img').remove();
    this.$container.addClass('no-image');
  };

  /**
   * Update visual hotspot placement
   *
   * @param {Number} x Value in percent
   * @param {Number} y Value in percent
   */
  ImageCoordinateSelector.prototype.updateHotspot = function (x, y) {
    // Set visual element
    var left = x + '%';
    var top = y + '%';
    if (!this.legacyPositioning) {
      left += ' - 5px';
      top += ' - 5px';
    }
    this.$hotspot.css({
      left: 'calc(' + left + ')',
      top: 'calc(' + top + ')',
      display: 'block'
    });
  };

  /**
   * Making sure percent is an integer between 0 and 100
   *
   * @param {Number} percent
   * @returns {Number}
   */
  ImageCoordinateSelector.prototype.fixPercent = function (percent) {
    if (isNaN(percent)) {
      percent = 50;
    }
    return percent < 0 ? 0 : (percent > 100 ? 100 : percent);
  };


  /**
   * Validate the current values. Invoked by core
   *
   * @returns {Boolean} Valid or not
   */
  ImageCoordinateSelector.prototype.validate = function () {
    return this.params !== undefined && this.params.x !== undefined && this.params.y !== undefined &&
           this.params.x >= 0 && this.params.x <= 100 &&
           this.params.y >= 0 && this.params.y <= 100;
  };

  /**
   * Remove me. Invoked by core
   */
  ImageCoordinateSelector.prototype.remove = function () {
    this.$imgContainer.remove();
  };

  return ImageCoordinateSelector;
})(H5P.jQuery);
