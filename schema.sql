CREATE TABLE IF NOT EXISTS profiles (
  id serial PRIMARY KEY,
  email text NOT NULL UNIQUE,
  password_hash text NOT NULL,
  user_role text NOT NULL CHECK (user_role IN ('donor', 'ngo', 'volunteer')),
  organization_name text NOT NULL,
  impact_points int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS donations (
  id serial PRIMARY KEY,
  donor_id int NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  description text NOT NULL,
  cargo_size text NOT NULL CHECK (cargo_size IN ('small', 'medium', 'large')),
  status text NOT NULL DEFAULT 'available' CHECK (status IN ('available', 'claimed', 'picked_up', 'completed', 'breached')),
  general_area text NOT NULL,
  precise_address text NOT NULL,
  donor_phone text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS claims (
  id serial PRIMARY KEY,
  donation_id int NOT NULL UNIQUE REFERENCES donations(id) ON DELETE CASCADE,
  receiver_id int NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  pickup_otp text NOT NULL,
  claimed_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL
);
