var scorm = pipwerks.SCORM;

function init() {
  scorm.init();
}

function set(param, value) {
  return scorm.set(param, value);
}

function get(param) {
  return scorm.get(param);
}

var ended = false;

function end() {
  if (ended) {
    return;
  }
  ended = true;
  scorm.quit();
}

window.onload = function () {
  init();
};

// Chrome no longer runs unload handlers, so the session is closed on pagehide
// (fired on navigation and tab close). Not beforeunload: it also fires on
// mailto and download links while the SCO stays open.
window.addEventListener('pagehide', end);

/**
 * Read the mastery (passing) score from the LMS as a fraction between 0 and 1.
 * Returns undefined if the LMS / manifest does not define one.
 */
function getMasteryScore() {
  var value;
  if (scorm.version == '2004') {
    // cmi.scaled_passing_score is already a fraction (-1..1)
    value = parseFloat(scorm.get('cmi.scaled_passing_score'));
    return isNaN(value) ? undefined : value;
  }
  // SCORM 1.2: adlcp:masteryscore is a percentage (0..100)
  value = parseFloat(scorm.get('cmi.student_data.mastery_score'));
  return isNaN(value) ? undefined : value / 100;
}

/**
 * Handle an xAPI result.
 *
 * - result.score.scaled (0..1) is always reported as cmi score (0..100), so
 *   partial progress (e.g. 8 of 10 slides viewed = 80) reaches the LMS.
 * - The status is only set to "completed" when the statement says so
 *   (result.completion === true). Statements that only report progress set
 *   "incomplete" - or "passed" once the mastery score has been reached.
 * - A passed/completed status is never downgraded by a progress statement
 *   (e.g. when the learner re-launches the content), and a progress statement
 *   never lowers an already stored (higher) score.
 */
var onCompleted = function (result) {
  if (!result || !result.score || typeof result.score.scaled !== 'number') {
    return;
  }

  var is2004 = scorm.version == '2004';
  var scaled = result.score.scaled;
  var raw = Math.round(scaled * 10000) / 100; // two decimals, avoids 28.999999999999996
  var isCompletion = result.completion === true;
  var masteryScore = getMasteryScore();
  var reachedMastery = masteryScore !== undefined && scaled >= masteryScore;
  var currentStatus = scorm.status('get');
  var alreadyDone = currentStatus === 'passed' || currentStatus === 'completed';

  var scoreKey = is2004 ? 'cmi.score.raw' : 'cmi.core.score.raw';
  var storedRaw = parseFloat(scorm.get(scoreKey));
  var writeScore = isCompletion || isNaN(storedRaw) || raw > storedRaw;

  if (writeScore) {
    if (is2004) {
      scorm.set('cmi.score.raw', raw);
      scorm.set('cmi.score.min', '0');
      scorm.set('cmi.score.max', '100');
      scorm.set('cmi.score.scaled', scaled);
    } else {
      scorm.set('cmi.core.score.raw', raw);
      scorm.set('cmi.core.score.min', '0');
      scorm.set('cmi.core.score.max', '100');
    }
  }

  if (is2004) {
    if (isCompletion) {
      scorm.status('set', 'completed');
    } else if (!alreadyDone) {
      scorm.status('set', 'incomplete');
    }
    if (masteryScore !== undefined && (isCompletion || reachedMastery)) {
      scorm.set('cmi.success_status', reachedMastery ? 'passed' : 'failed');
    }
  } else {
    var status;
    if (masteryScore === undefined) {
      status = isCompletion ? 'completed' : 'incomplete';
    } else if (reachedMastery) {
      status = 'passed';
    } else {
      status = isCompletion ? 'failed' : 'incomplete';
    }
    // Don't downgrade a finished lesson because of a later progress report
    if (!(alreadyDone && !isCompletion && (status === 'incomplete' || status === 'failed'))) {
      scorm.status('set', status);
    }
  }

  // Save/commit the data to the LMS
  scorm.save();
};

// Some H5P content types require this to be set on the platform in order to allow submission of results
H5PIntegration.reportingIsEnabled = true;

H5P.externalDispatcher.on('xAPI', function (event) {
  var statement = event.data.statement;
  if (!statement.result) {
    return;
  }
  // Only the package itself reports to the LMS. Statements of embedded parts
  // (a round, a question in a set) carry a subContentId and would otherwise be
  // taken for the result of the whole package.
  var extensions =
    statement.object &&
    statement.object.definition &&
    statement.object.definition.extensions;
  if (extensions && extensions['http://h5p.org/x-api/h5p-subContentId']) {
    return;
  }
  onCompleted(statement.result);
});
