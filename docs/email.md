# Email: accounts and newsletters

All email leaves as `BlindJam <noreply@blindjam.com>` through [Resend](https://resend.com), region eu-west-1.
The domain is verified there with three records at GoDaddy: TXT `resend._domainkey`, CNAME `rsend` and CNAME `send`.
Deleting one of them stops all email.

## Settings on the server

| Name | What it does |
|------|--------------|
| `RESEND_API_KEY` | Sending. A key with "Sending access" for blindjam.com only. **Without it nobody can sign up**, because the address has to be verified. |
| `RESEND_WEBHOOK_SECRET` | Lets Resend report what arrived. Webhook address: `https://blindjam.com/webhooks/resend`, events delivered, bounced, complained, failed and suppressed. Without it newsletters still go out, but "delivered" stays empty and dead addresses stay on the list. |
| `SOLID_QUEUE_IN_PUMA` | Runs the job queue inside the web server. Set in `docker-compose.riga-travel.yml`. Scheduled newsletters need it. |

They live in `/opt/blindjam/.env`, never in git.

## Accounts

- Signing up sends a link that works for 24 hours. The link asks for the password, so somebody who only sees the email
  (or signs up with the address of another person) gets nowhere.
- Ten wrong passwords lock an account for 15 minutes. The answer is the same for a wrong password, a locked account and
  an address nobody uses. Signing up with an address that has an account emails its owner instead.
- A password link works for 1 hour and once. A new password signs out every other device and is reported by email.
- Links never reach the log.

## Newsletters

Admin → Email. **Email templates** are saved emails to start from, **Newsletters** are written, tested, scheduled and
counted, **Subscribers** is the list. Only people who confirmed from their inbox get anything.

An email is a list of blocks (JSON). `Newsletters::BlockCleaner` decides what a block may hold, whatever the editor
sends. `app/views/newsletter_mailer/blocks/` turns each kind into HTML and plain text, so the canvas of the editor, the
preview and the email itself are the same thing. To add a kind of block, give it: fields in `BlockCleaner`, two partials
there, a panel in `app/views/admin/email_editor/panels/`, a name in `config/locales/email_admin.en.yml` and a place in
`EmailHelper::EMAIL_BLOCKS`.

How sending works:

1. `NewsletterClockJob` runs every minute (`config/recurring.yml`). It starts what is due and picks up what stopped.
2. Starting writes one `newsletter_deliveries` row per subscriber. The database allows one row per person and newsletter.
3. `Newsletters::SendRun` claims rows, sends them one at a time and stops after 40 seconds; the next job goes on. Only
   one run per newsletter works at a time. Every email carries a key, so Resend ignores a second try of the same one.
4. When Resend is busy it tries again shortly; when the daily limit is reached, an hour later. A wrong key stops the
   newsletter with the reason on its page, and "Send to everybody who is still missing" goes on from there.

**Who gets it** is everybody who is subscribed, or only those who are in chosen groups (`audience` and
`newsletter_campaign_groups`). Groups never add anybody: a member who hasn't confirmed the newsletter gets none, and the
page says how many that are. It is decided when sending starts. If the groups are gone by then nothing is sent, and a
repeating newsletter ends.

A repeating newsletter makes a new one for every date, counted from the first date in the chosen time zone.

Unsubscribing takes one press, in every email and through the button of the email program. An address that bounces for
good, or somebody who reports spam, is taken off the list. Deleting a subscriber keeps the numbers without the person.

Opens and clicks are counted by our own links, only in newsletters, and never in account emails. The sign-up form says
so, and each newsletter can switch it off. Opens are an estimate.

## The Spotify and tester demo email

**Spotify import and tester demo** is under Email templates and among the ready-made ones
(`StarterBlocks::SPOTIFY_PREVIEW`). Its buttons lead to `/demo`; change the address in the settings of the two banners.
The page of a newsletter warns when the demo is closed or a chosen group can't open it.

Its pictures are in `public/email`: `demo-screen.png` and `feature-parts.png` are real screens of the demo, the others are
drawn. `demo-parts.gif` moves for under five seconds and then rests; Outlook shows only its first picture. Say nothing in
it that the game can't do: there is no lyrics game, so it isn't mentioned.
