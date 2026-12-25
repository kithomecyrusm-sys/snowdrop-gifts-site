# snow lii

A festive two-way gift exchange. Both people use the same room name and room
password to send and receive gifts.

## Run locally

Requires Node.js 20 or later.

```sh
npm start
```

Open `http://localhost:3000`. The first person entering a new room creates it
by choosing a password; the other person joins with the same room name and
password. Room passwords must be at least 8 characters. The server stores
salted password hashes, not the original passwords.

Gift data is stored in `gifts.json` by default. Keep that file private and
back it up if you need to preserve local data.

## Deploy on Netlify

In Netlify, choose **Add new site → Import an existing project**, connect
GitHub, and select this repository. Netlify reads `netlify.toml` to publish
the `public` directory and deploy the API function. The function stores room
passwords and gifts in Netlify Blobs, so data persists across deploys. Netlify
Blobs and Functions are subject to your plan's usage limits.

Locally, the existing Node server continues to store data in `gifts.json`.
Share the deployed app URL along with the exact room name and its password.

## Deploy publicly

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/kithomecyrusm-sys/snowdrop-gifts-site)
