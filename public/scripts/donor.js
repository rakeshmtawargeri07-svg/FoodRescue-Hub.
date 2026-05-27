const profileKey = 'foodrescue_profile';
const openDrawerBtn = document.getElementById('open-drawer');
const closeDrawerBtn = document.getElementById('close-drawer');
const drawer = document.getElementById('drawer');
const donationForm = document.getElementById('donation-form');
const donationList = document.getElementById('donation-list');
const donationStatus = document.getElementById('donation-status');
const impactScore = document.getElementById('impact-score');

const profile = (() => {
  const raw = localStorage.getItem(profileKey);
  try {
    return raw ? JSON.parse(raw) : null;
  } catch (error) {
    return null;
  }
})();

const logoutBtn = document.getElementById('logout-btn');

if (!profile || profile.user_role !== 'donor') {
  window.location.href = 'auth.html';
}

logoutBtn?.addEventListener('click', () => {
  localStorage.removeItem(profileKey);
  window.location.href = 'auth.html';
});

openDrawerBtn.addEventListener('click', () => drawer.classList.add('open'));
closeDrawerBtn.addEventListener('click', () => drawer.classList.remove('open'));

function statusBadgeClass(status) {
  const mappings = {
    available: 'bg-emerald-500/10 text-emerald-300 border border-emerald-500/20',
    claimed: 'bg-sky-500/10 text-sky-300 border border-sky-500/20',
    picked_up: 'bg-amber-500/10 text-amber-300 border border-amber-500/20',
    completed: 'bg-emerald-700/10 text-emerald-200 border border-emerald-700/20',
    breached: 'bg-red-500/10 text-red-300 border border-red-500/20',
  };
  return mappings[status] || 'bg-slate-500/10 text-slate-300 border border-slate-500/20';
}

function renderDonationCard(donation) {
  const card = document.createElement('div');
  card.className = 'glass-card rounded-3xl border border-slate-700 p-6';
  card.innerHTML = `
    <div class="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
      <div>
        <p class="text-sm uppercase tracking-[0.3em] text-slate-400">${donation.cargo_size}</p>
        <h3 class="mt-2 text-xl font-semibold text-white">${donation.description}</h3>
        <p class="mt-2 text-slate-400">${donation.general_area}</p>
      </div>
      <span class="rounded-full px-3 py-1 text-sm ${statusBadgeClass(donation.status)}">${donation.status}</span>
    </div>
  `;
  return card;
}

function updateImpactScore() {
  impactScore.textContent = profile.impact_points || 0;
}

function loadDonations() {
  fetch(`/api/donor-donations?donor_id=${profile.id}`)
    .then((res) => res.json())
    .then((data) => {
      donationList.innerHTML = '';
      data.donations.forEach((donation) => donationList.appendChild(renderDonationCard(donation)));
    });
}

donationForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  donationStatus.textContent = '';

  const description = document.getElementById('donation-description').value.trim();
  const cargo_size = document.getElementById('donation-size').value;
  const general_area = document.getElementById('donation-general').value.trim();
  const precise_address = document.getElementById('donation-precise').value.trim();
  const donor_phone = document.getElementById('donation-phone').value.trim();

  const response = await fetch('/api/donations', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      donor_id: profile.id,
      description,
      cargo_size,
      general_area,
      precise_address,
      donor_phone,
    }),
  });

  const body = await response.json();
  if (!response.ok) {
    donationStatus.textContent = body.error || 'Unable to submit donation.';
    return;
  }

  donationStatus.textContent = 'Donation broadcast successfully.';
  donationForm.reset();
  loadDonations();
});

const socket = io();
socket.on('new_donation', (payload) => {
  if (payload.donor_id === profile.id) {
    loadDonations();
  }
});
socket.on('donation_claimed', ({ donor_id }) => {
  if (donor_id === profile.id) {
    loadDonations();
  }
});
socket.on('donation_picked_up', ({ donor_id }) => {
  if (donor_id === profile.id) {
    loadDonations();
  }
});
socket.on('donation_completed', ({ donor_id }) => {
  if (donor_id === profile.id) {
    profile.impact_points = (profile.impact_points || 0) + 100;
    updateImpactScore();
    loadDonations();
  }
});

updateImpactScore();
loadDonations();
