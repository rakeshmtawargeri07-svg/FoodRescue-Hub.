const path = require('path');
const express = require('express');
const http = require('http');
const cors = require('cors');
const dotenv = require('dotenv');
const bcrypt = require('bcryptjs');
const { createClient } = require('@supabase/supabase-js');
const { Server } = require('socket.io');

dotenv.config();

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: '*',
  },
});

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SUPABASE_URL || !SUPABASE_KEY) {
  console.error('Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env. Please configure Supabase before starting.');
  process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

function sanitizeText(value) {
  return String(value || '').trim();
}

function generateOtp() {
  return String(Math.floor(1000 + Math.random() * 9000));
}

function getPublicProfile(profile) {
  if (!profile) return null;
  return {
    id: profile.id,
    email: profile.email,
    user_role: profile.user_role,
    organization_name: profile.organization_name,
    impact_points: profile.impact_points,
    created_at: profile.created_at,
  };
}

async function hashPassword(password) {
  return bcrypt.hash(password, 10);
}

async function comparePassword(password, hash) {
  return bcrypt.compare(password, hash);
}

async function findProfileByEmail(email) {
  const normalizedEmail = sanitizeText(email).toLowerCase();
  const { data, error } = await supabase
    .from('profiles')
    .select('id, email, password_hash, user_role, organization_name, impact_points, created_at')
    .eq('email', normalizedEmail)
    .limit(1)
    .single();

  if (error && error.code !== 'PGRST116') {
    throw error;
  }

  return data || null;
}

async function findProfileById(id) {
  const { data, error } = await supabase
    .from('profiles')
    .select('id, email, password_hash, user_role, organization_name, impact_points, created_at')
    .eq('id', Number(id))
    .limit(1)
    .single();

  if (error && error.code !== 'PGRST116') {
    throw error;
  }

  return data || null;
}

async function createProfile(profile) {
  const { data, error } = await supabase
    .from('profiles')
    .insert({
      email: profile.email,
      password_hash: profile.password_hash,
      user_role: profile.user_role,
      organization_name: profile.organization_name,
      impact_points: 0,
    })
    .select('*')
    .single();

  if (error) {
    throw error;
  }

  return data;
}

async function createDonation(donation) {
  const { data, error } = await supabase
    .from('donations')
    .insert({
      donor_id: donation.donor_id,
      description: donation.description,
      cargo_size: donation.cargo_size,
      status: donation.status,
      general_area: donation.general_area,
      precise_address: donation.precise_address,
      donor_phone: donation.donor_phone,
    })
    .select('*')
    .single();

  if (error) {
    throw error;
  }

  return data;
}

async function getAvailableDonations() {
  const { data, error } = await supabase
    .from('donations')
    .select('id, donor_id, description, cargo_size, general_area, status, created_at')
    .eq('status', 'available')
    .order('created_at', { ascending: false });

  if (error) {
    throw error;
  }

  return data;
}

async function getDonorDonations(donor_id) {
  const { data, error } = await supabase
    .from('donations')
    .select('id, donor_id, description, cargo_size, general_area, status, created_at')
    .eq('donor_id', Number(donor_id))
    .order('created_at', { ascending: false });

  if (error) {
    throw error;
  }

  return data;
}

async function findDonationById(id) {
  const { data, error } = await supabase
    .from('donations')
    .select('*')
    .eq('id', Number(id))
    .limit(1)
    .single();

  if (error && error.code !== 'PGRST116') {
    throw error;
  }

  return data || null;
}

async function updateDonationStatus(id, status) {
  const { error } = await supabase
    .from('donations')
    .update({ status })
    .eq('id', Number(id));

  if (error) {
    throw error;
  }
}

async function createClaim(claim) {
  const { data, error } = await supabase
    .from('claims')
    .insert({
      donation_id: claim.donation_id,
      receiver_id: claim.receiver_id,
      pickup_otp: claim.pickup_otp,
      expires_at: claim.expires_at,
    })
    .select('*')
    .single();

  if (error) {
    throw error;
  }

  return data;
}

async function findClaimByDonationAndReceiver(donation_id, receiver_id) {
  const { data, error } = await supabase
    .from('claims')
    .select('*')
    .eq('donation_id', Number(donation_id))
    .eq('receiver_id', Number(receiver_id))
    .limit(1)
    .single();

  if (error && error.code !== 'PGRST116') {
    throw error;
  }

  return data || null;
}

async function findActiveClaimForReceiver(receiver_id) {
  const { data, error } = await supabase
    .from('claims')
    .select('*')
    .eq('receiver_id', Number(receiver_id))
    .order('claimed_at', { ascending: false })
    .limit(1)
    .single();

  if (error && error.code !== 'PGRST116') {
    throw error;
  }

  return data || null;
}

async function addImpactPointsToDonor(donor_id, points) {
  const { data, error } = await supabase
    .from('profiles')
    .select('impact_points')
    .eq('id', Number(donor_id))
    .limit(1)
    .single();

  if (error) {
    throw error;
  }

  const newPoints = Number(data.impact_points || 0) + Number(points);
  const { error: updateError } = await supabase
    .from('profiles')
    .update({ impact_points: newPoints })
    .eq('id', Number(donor_id));

  if (updateError) {
    throw updateError;
  }
}

app.post('/api/auth', async (req, res) => {
  const { action, email, password, role, organization } = req.body;
  const normalizedEmail = sanitizeText(email).toLowerCase();

  if (!normalizedEmail || !password || !role || !organization) {
    return res.status(400).json({ error: 'Missing required fields.' });
  }

  try {
    const existing = await findProfileByEmail(normalizedEmail);
    if (action === 'signup') {
      if (existing) {
        return res.status(409).json({ error: 'Email already exists.' });
      }

      const password_hash = await hashPassword(password);
      const profile = await createProfile({
        email: normalizedEmail,
        password_hash,
        user_role: role,
        organization_name: sanitizeText(organization),
      });

      return res.json({ profile: getPublicProfile(profile) });
    }

    if (action === 'login') {
      if (!existing) {
        return res.status(401).json({ error: 'Invalid credentials.' });
      }

      const isValid = await comparePassword(password, existing.password_hash);
      if (!isValid) {
        return res.status(401).json({ error: 'Invalid credentials.' });
      }

      return res.json({ profile: getPublicProfile(existing) });
    }

    return res.status(400).json({ error: 'Invalid action.' });
  } catch (error) {
    console.error('Auth error:', error.message || error);
    return res.status(500).json({ error: 'Supabase error during auth.' });
  }
});

app.get('/api/donations', async (req, res) => {
  try {
    const visible = await getAvailableDonations();
    res.json({ donations: visible });
  } catch (error) {
    console.error('Donations error:', error.message || error);
    res.status(500).json({ error: 'Unable to load donations.' });
  }
});

app.get('/api/donor-donations', async (req, res) => {
  const donorId = req.query.donor_id;
  if (!donorId) {
    return res.status(400).json({ error: 'Missing donor_id query parameter.' });
  }

  try {
    const donations = await getDonorDonations(donorId);
    res.json({ donations });
  } catch (error) {
    console.error('Donor donations error:', error.message || error);
    res.status(500).json({ error: 'Unable to load donor donations.' });
  }
});

app.post('/api/donations', async (req, res) => {
  const { donor_id, description, cargo_size, general_area, precise_address, donor_phone } = req.body;
  if (!donor_id || !description || !cargo_size || !general_area || !precise_address || !donor_phone) {
    return res.status(400).json({ error: 'Missing donation fields.' });
  }

  try {
    const profile = await findProfileById(donor_id);
    if (!profile || profile.user_role !== 'donor') {
      return res.status(403).json({ error: 'Only donors may create donations.' });
    }

    const donation = await createDonation({
      donor_id: Number(donor_id),
      description: sanitizeText(description),
      cargo_size: sanitizeText(cargo_size),
      status: 'available',
      general_area: sanitizeText(general_area),
      precise_address: sanitizeText(precise_address),
      donor_phone: sanitizeText(donor_phone),
    });

    io.emit('new_donation', {
      id: donation.id,
      donor_id: donation.donor_id,
      description: donation.description,
      cargo_size: donation.cargo_size,
      general_area: donation.general_area,
      status: donation.status,
      created_at: donation.created_at,
    });

    res.json({ donation: { ...donation, precise_address: undefined, donor_phone: undefined } });
  } catch (error) {
    console.error('Donation create error:', error.message || error);
    res.status(500).json({ error: 'Unable to create donation.' });
  }
});

app.post('/api/claim', async (req, res) => {
  const { donation_id, receiver_id } = req.body;

  try {
    const donation = await findDonationById(donation_id);
    const receiver = await findProfileById(receiver_id);

    if (!donation || donation.status !== 'available') {
      return res.status(409).json({ error: 'Donation already claimed or unavailable.' });
    }

    if (!receiver || !['ngo', 'volunteer'].includes(receiver.user_role)) {
      return res.status(403).json({ error: 'Only receivers may accept pickups.' });
    }

    await updateDonationStatus(donation.id, 'claimed');
    const otp = generateOtp();
    const claim = await createClaim({
      donation_id: donation.id,
      receiver_id: receiver.id,
      pickup_otp: otp,
      expires_at: new Date(Date.now() + 45 * 60000).toISOString(),
    });

    io.emit('donation_claimed', { donation_id: donation.id, donor_id: donation.donor_id });
    io.emit('remove_donation', { donation_id: donation.id });

    return res.json({
      claim: {
        donation_id: claim.donation_id,
        receiver_id: claim.receiver_id,
        pickup_otp: claim.pickup_otp,
        expires_at: claim.expires_at,
      },
    });
  } catch (error) {
    console.error('Claim error:', error.message || error);
    res.status(500).json({ error: 'Unable to process claim.' });
  }
});

app.post('/api/verify', async (req, res) => {
  const { donation_id, receiver_id, otp } = req.body;

  try {
    const claim = await findClaimByDonationAndReceiver(donation_id, receiver_id);
    const donation = await findDonationById(donation_id);

    if (!claim || !donation || donation.status !== 'claimed') {
      return res.status(404).json({ error: 'Active claim not found.' });
    }

    if (claim.pickup_otp !== String(otp).trim()) {
      return res.status(403).json({ error: 'OTP mismatch.', lockout: 60 });
    }

    await updateDonationStatus(donation.id, 'picked_up');

    io.emit('donation_picked_up', { donation_id: donation.id, donor_id: donation.donor_id });
    res.json({ donation_id: donation.id, status: 'picked_up' });
  } catch (error) {
    console.error('Verify error:', error.message || error);
    res.status(500).json({ error: 'Unable to verify pickup.' });
  }
});

app.post('/api/dropoff', async (req, res) => {
  const { donation_id, receiver_id, photo } = req.body;
  if (!donation_id || !receiver_id || !photo) {
    return res.status(400).json({ error: 'Missing dropoff payload.' });
  }

  try {
    const claim = await findClaimByDonationAndReceiver(donation_id, receiver_id);
    const donation = await findDonationById(donation_id);
    if (!claim || !donation || donation.status !== 'picked_up') {
      return res.status(409).json({ error: 'Dropoff cannot be completed yet.' });
    }

    await updateDonationStatus(donation.id, 'completed');
    await addImpactPointsToDonor(donation.donor_id, 100);

    io.emit('donation_completed', { donation_id: donation.id, donor_id: donation.donor_id });
    res.json({ donation_id: donation.id, status: 'completed' });
  } catch (error) {
    console.error('Dropoff error:', error.message || error);
    res.status(500).json({ error: 'Unable to complete dropoff.' });
  }
});

app.get('/api/active-claim/:receiver_id', async (req, res) => {
  const receiverId = Number(req.params.receiver_id);

  try {
    const claim = await findActiveClaimForReceiver(receiverId);
    if (!claim) {
      return res.json({ claim: null });
    }

    const donation = await findDonationById(claim.donation_id);
    if (!donation) {
      return res.json({ claim: null });
    }

    res.json({
      claim: {
        donation_id: claim.donation_id,
        pickup_otp: claim.pickup_otp,
        expires_at: claim.expires_at,
        donation: {
          id: donation.id,
          description: donation.description,
          cargo_size: donation.cargo_size,
          general_area: donation.general_area,
          precise_address: donation.precise_address,
          donor_phone: donation.donor_phone,
          status: donation.status,
        },
      },
    });
  } catch (error) {
    console.error('Active claim error:', error.message || error);
    res.status(500).json({ error: 'Unable to load active claim.' });
  }
});

io.on('connection', (socket) => {
  socket.on('disconnect', () => {});
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`FoodRescue Hub server running on http://localhost:${PORT}`);
});
