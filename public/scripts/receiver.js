const profileKey = 'foodrescue_profile';
const feedList = document.getElementById('feed-list');
const activeClaimStatus = document.getElementById('active-claim-status');
const otpForm = document.getElementById('otp-form');
const otpInput = document.getElementById('otp-input');
const otpResponse = document.getElementById('otp-response');
const dropoffSection = document.getElementById('dropoff-section');
const dropoffForm = document.getElementById('dropoff-form');
const dropoffPhoto = document.getElementById('dropoff-photo');
const dropoffResponse = document.getElementById('dropoff-response');
const logoutBtn = document.getElementById('logout-btn');

const profile = (() => {
  const raw = localStorage.getItem(profileKey);
  try {
    return raw ? JSON.parse(raw) : null;
  } catch (error) {
    return null;
  }
})();

if (!profile || !['ngo', 'volunteer'].includes(profile.user_role)) {
  window.location.href = 'auth.html';
}

let activeClaim = null;
let lockoutTimer = null;

logoutBtn?.addEventListener('click', () => {
  localStorage.removeItem(profileKey);
  window.location.href = 'auth.html';
});

function renderFeedCard(donation) {
  const card = document.createElement('div');
  card.className = 'glass-card rounded-3xl border border-slate-700 p-6';
  card.dataset.id = donation.id;
  card.innerHTML = `
    <div class="flex items-start justify-between gap-4">
      <div>
        <p class="text-sm uppercase tracking-[0.3em] text-slate-400">${donation.cargo_size}</p>
        <h3 class="mt-2 text-xl font-semibold text-white">${donation.description}</h3>
        <p class="mt-3 text-slate-400">${donation.general_area}</p>
      </div>
      <button data-id="${donation.id}" class="accept-btn rounded-2xl bg-emerald-500 px-4 py-3 text-sm font-semibold text-slate-950 hover:bg-emerald-400 transition">Accept Pickup</button>
    </div>
  `;
  return card;
}

function updateActiveClaimDisplay() {
  if (!activeClaim) {
    activeClaimStatus.textContent = 'No active claim yet.';
    dropoffSection.classList.add('hidden');
    return;
  }

  const { donation, expires_at } = activeClaim;
  const statusText = donation.status === 'picked_up' ? 'Picked up' : donation.status === 'completed' ? 'Completed' : 'Claimed';
  const mapUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(donation.precise_address)}`;
  const phoneHref = `tel:${donation.donor_phone}`;

  activeClaimStatus.innerHTML = `
    <span class="text-emerald-300">${statusText}</span> — ${donation.description}<br />
    <span class="text-slate-400">Location unlocked:</span> <strong>${donation.precise_address}</strong><br />
    <span class="text-slate-400">Contact:</span> <a href="${phoneHref}" class="text-emerald-300 underline">${donation.donor_phone}</a><br />
    <span class="text-slate-400">Pickup OTP:</span> <strong>${activeClaim.pickup_otp}</strong><br />
    <span class="text-slate-400">OTP expires:</span> ${new Date(expires_at).toLocaleTimeString()}
  `;

  if (donation.status === 'picked_up') {
    dropoffSection.classList.remove('hidden');
    otpResponse.textContent = 'Pickup verified — capture and submit drop-off proof.';
  } else if (donation.status === 'completed') {
    dropoffSection.classList.add('hidden');
    otpResponse.textContent = 'Delivery completed. Thank you for your service!';
  } else {
    dropoffSection.classList.add('hidden');
  }
}

async function loadFeed() {
  const response = await fetch('/api/donations');
  const body = await response.json();
  feedList.innerHTML = '';
  body.donations.forEach((donation) => {
    const card = renderFeedCard(donation);
    feedList.appendChild(card);
  });
  attachAcceptHandlers();
}

function attachAcceptHandlers() {
  document.querySelectorAll('.accept-btn').forEach((button) => {
    button.addEventListener('click', async () => {
      const donationId = button.dataset.id;
      const response = await fetch('/api/claim', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ donation_id: donationId, receiver_id: profile.id }),
      });
      const body = await response.json();
      if (!response.ok) {
        otpResponse.textContent = body.error || 'Unable to claim pickup.';
        return;
      }
      await fetchActiveClaim();
      loadFeed();
    });
  });
}

async function fetchActiveClaim() {
  const response = await fetch(`/api/active-claim/${profile.id}`);
  const body = await response.json();
  if (body.claim) {
    activeClaim = body.claim;
  }
  updateActiveClaimDisplay();
}

function startLockout(seconds) {
  let remaining = seconds;
  const submitButton = document.getElementById('otp-submit');
  submitButton.disabled = true;
  otpInput.disabled = true;
  otpResponse.textContent = `Locked for ${remaining} seconds due to incorrect OTP.`;

  lockoutTimer = setInterval(() => {
    remaining -= 1;
    if (remaining <= 0) {
      clearInterval(lockoutTimer);
      lockoutTimer = null;
      submitButton.disabled = false;
      otpInput.disabled = false;
      otpResponse.textContent = 'You may retry the OTP now.';
      return;
    }
    otpResponse.textContent = `Locked for ${remaining} seconds due to incorrect OTP.`;
  }, 1000);
}

otpForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  otpResponse.textContent = '';
  if (!activeClaim) {
    otpResponse.textContent = 'No claim selected yet.';
    return;
  }

  const otp = otpInput.value.trim();
  const response = await fetch('/api/verify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ donation_id: activeClaim.donation_id || activeClaim.donation.id, receiver_id: profile.id, otp }),
  });
  const body = await response.json();
  if (!response.ok) {
    otpResponse.textContent = body.error || 'Verification failed.';
    if (body.lockout) {
      startLockout(body.lockout);
    }
    return;
  }

  otpResponse.textContent = 'Pickup verified. Status updated to picked_up.';
  otpInput.value = '';
  await fetchActiveClaim();
  loadFeed();
});

dropoffForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  dropoffResponse.textContent = '';
  if (!activeClaim || !activeClaim.donation || activeClaim.donation.status !== 'picked_up') {
    dropoffResponse.textContent = 'No pickup to complete yet.';
    return;
  }

  const file = dropoffPhoto.files[0];
  if (!file) {
    dropoffResponse.textContent = 'Please select a photo to submit.';
    return;
  }

  const reader = new FileReader();
  reader.onload = async () => {
    const response = await fetch('/api/dropoff', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ donation_id: activeClaim.donation.id, receiver_id: profile.id, photo: reader.result }),
    });
    const body = await response.json();
    if (!response.ok) {
      dropoffResponse.textContent = body.error || 'Unable to complete dropoff.';
      return;
    }
    dropoffResponse.textContent = 'Delivery completed successfully.';
    dropoffPhoto.value = '';
    await fetchActiveClaim();
    loadFeed();
  };
  reader.readAsDataURL(file);
});

const socket = io();
socket.on('new_donation', () => loadFeed());
socket.on('remove_donation', ({ donation_id }) => {
  const card = feedList.querySelector(`[data-id='${donation_id}']`);
  if (card) card.remove();
});
socket.on('donation_claimed', ({ donation_id }) => {
  const card = feedList.querySelector(`[data-id='${donation_id}']`);
  if (card) card.remove();
});
socket.on('donation_picked_up', () => {
  if (activeClaim) {
    otpResponse.textContent = 'Donation picked up successfully.';
  }
});

fetchActiveClaim();
loadFeed();
