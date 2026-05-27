const profileKey = 'foodrescue_profile';
const roleDonorBtn = document.getElementById('role-donor');
const roleNgoBtn = document.getElementById('role-ngo');
const roleVolunteerBtn = document.getElementById('role-volunteer');
const authForm = document.getElementById('auth-form');
const toggleActionBtn = document.getElementById('toggle-action');
const actionInput = document.getElementById('action');
const authMessage = document.getElementById('auth-message');

let selectedRole = 'donor';
let authAction = 'login';

function updateRoleButtons() {
  const buttons = [
    { element: roleDonorBtn, role: 'donor' },
    { element: roleNgoBtn, role: 'ngo' },
    { element: roleVolunteerBtn, role: 'volunteer' },
  ];

  buttons.forEach(({ element, role }) => {
    element.classList.toggle('text-white', selectedRole === role);
    element.classList.toggle('text-slate-400', selectedRole !== role);
  });
}

function updateActionText() {
  toggleActionBtn.textContent = authAction === 'login' ? 'Switch to Sign Up' : 'Switch to Login';
}

roleDonorBtn.addEventListener('click', () => {
  selectedRole = 'donor';
  updateRoleButtons();
});

roleNgoBtn.addEventListener('click', () => {
  selectedRole = 'ngo';
  updateRoleButtons();
});

roleVolunteerBtn.addEventListener('click', () => {
  selectedRole = 'volunteer';
  updateRoleButtons();
});

toggleActionBtn.addEventListener('click', () => {
  authAction = authAction === 'login' ? 'signup' : 'login';
  actionInput.value = authAction;
  updateActionText();
});

authForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  authMessage.textContent = '';

  const email = document.getElementById('email').value.trim();
  const password = document.getElementById('password').value.trim();
  const organization = document.getElementById('organization').value.trim();

  const response = await fetch('/api/auth', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      action: authAction,
      email,
      password,
      role: selectedRole,
      organization,
    }),
  });

  const body = await response.json();
  if (!response.ok) {
    authMessage.textContent = body.error || 'Unable to authenticate.';
    return;
  }

  const profile = body.profile;
  if (profile) {
    localStorage.setItem(profileKey, JSON.stringify(profile));
    window.location.href = profile.user_role === 'donor' ? 'donor.html' : 'receiver.html';
  }
});

updateRoleButtons();
updateActionText();
