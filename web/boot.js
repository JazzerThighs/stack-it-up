// Wire recovery before loading the app so a failed import still leaves working controls.
document.getElementById('retryStartup').addEventListener('click', () => location.reload());
document.getElementById('dismissStartup').addEventListener('click', () => {
  document.getElementById('startupScreen').hidden = true;
});

import('./app.js').catch(error => {
  document.getElementById('startupScreen').hidden = false;
  document.getElementById('startupError').textContent = 'Unable to load the app: ' + error.message;
  document.getElementById('startupActions').hidden = false;
});
