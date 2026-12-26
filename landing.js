(() => {
  const gate = document.querySelector('#landing-gate');
  const form = document.querySelector('#landing-form');
  const input = document.querySelector('#landing-passcode');
  const error = document.querySelector('#landing-error');
  const unlockedKey = 'muse-landing-unlocked';
  const decorativePasscode = 'z00TvW4sth3BEstu2t*ur!';
  const background = [...document.body.children].filter(element => element !== gate);

  function setLocked(locked) {
    gate.hidden = !locked;
    background.forEach(element => { element.inert = locked; });
  }

  if (sessionStorage.getItem(unlockedKey) === 'true') {
    setLocked(false);
  } else {
    setLocked(true);
    input.focus();
  }

  form.addEventListener('submit', event => {
    event.preventDefault();
    if (input.value !== decorativePasscode) {
      error.textContent = 'That passcode does not match. Try again.';
      error.hidden = false;
      input.select();
      return;
    }

    sessionStorage.setItem(unlockedKey, 'true');
    error.hidden = true;
    setLocked(false);
    document.querySelector('#menu-toggle').focus();
  });
})();
