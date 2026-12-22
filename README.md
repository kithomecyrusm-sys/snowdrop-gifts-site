# Snowdrop Gifts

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

## Deploy on Render

The included `render.yaml` is a Render Blueprint for the Node web service. Push
this project to a GitHub repository, then create a new Blueprint in Render and
select that repository. The configured persistent disk keeps room passwords
and gifts between deploys; persistent disks require a paid Render web-service
plan. The app can start without the disk locally, using `gifts.json` instead.

Share the deployed app URL along with the exact room name and its password.
