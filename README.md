# FoodRescue Hub

This workspace contains a prototype implementation of the FoodRescue Hub website based on the provided instructions.

## Project structure

- `server.js` - Node.js Express backend with Socket.io for real-time updates.
- `package.json` - Node dependency manifest.
- `public/` - Static frontend pages and scripts.
- `public/index.html` - Landing page.
- `public/auth.html` - Login/signup gateway.
- `public/donor.html` - Donor dashboard and broadcast form.
- `public/receiver.html` - Receiver feed and claim workflow.

## Run locally

1. Open a terminal in this folder.
2. Run `npm install`.
3. Create a `.env` file from `.env.example` and fill in your Supabase values.
4. Run `npm start`.
5. Open `http://localhost:3000` in your browser.

## Supabase setup

1. Create a Supabase project at https://app.supabase.com.
2. Copy `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` from the project settings.
3. Copy `.env.example` to `.env`.
4. Add your Supabase values to `.env`.
5. Open `schema.sql` in the Supabase SQL editor and run the script.
6. Start the app with `npm start`.

## Backend details

- The backend uses the Supabase service role key on the server side to perform inserts and updates.
- `profiles`, `donations`, and `claims` are stored in Supabase Postgres.
- Socket.io is still used for real-time donation events.  
