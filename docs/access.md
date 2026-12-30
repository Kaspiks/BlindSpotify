# Groups, roles, tiers and what somebody may do

Everything is set up in the admin panel under **People and access**. No code change is needed for a new group, role, tier or invitation.

## Who decides what

| Thing | Decides | Where |
|---|---|---|
| **Role** | What a person may do. One for the account; people without one have the default role ("player") | Roles and permissions |
| **Tier** | What their subscription includes, and limits. It never allows anything by itself | Subscription tiers |
| **Group** | Which playlists and decks its members get, and extra rules: allow, allow even outside the tier, or block | Groups |
| **Role in a group** | What a member may do inside that group (invite people). Must be marked "Can be given inside a group" | The group's page |
| **Person** | Rules, playlists and decks for one account only | The user's page |
| **Admin** | `users.admin`. Opens the admin panel and allows everything. No role, group or invitation can give it | The user's edit page |

`Access` (`app/models/access.rb`) gives the one answer, in this order:

1. A suspended account may do nothing. An admin may do everything.
2. **Block** from the person or any of their groups wins over everything else.
3. Somebody has to allow it: role, group, role in a group, or the person.
4. The tier has to include it, unless a group or the person says "even outside the tier".

The user's page in the admin panel shows every answer with its reason.

```ruby
Access.for(user).can?("playlists.play")
Access.for(user).can?("users.invite", group: group)
Access.for(user).playlists(:view)          # also :play and :print; a relation
Access.for(user).decision("tv_mode.access") # with the reason
```

Answers are kept for one request only (`Current.access`), so a change counts from the next click. An open room checks again at the next song.

## Permissions

They are listed in `config/access.yml` with their names and explanations, because the code has to ask for each one. To add one: add it there, check it in a policy, run `bin/rails runner "Access::Setup.call"` (the seeds do it too). It then shows up in every form.

Deezer and Spotify import are two permissions, so a role, group, tier or person can have either, both or none. **Spotify import is off for everybody but admins until it is allowed**: it uses paid GPU time.

## Playlists and decks

- "Everybody can play it in rooms" (`shared`) is on for playlists that existed before, as it was. Turn it off to keep a playlist to its owner and those it is shared with. Imports with whole songs start with it off.
- Each share has three rights: see (open it and its songs), play, print (download its cards).
- The QR code of a single song (`/q/<token>`) plays for whoever holds the card. The code of a deck card (`/q/d/<deck>/<card>`) can be guessed, so it checks the deck.
- Songs added from another playlist are copies that share the sound file.

## Printed cards

The admin page of a playlist asks what goes on the front; the QR code is always on the back.

| Front | Playlist | Deck |
|---|---|---|
| Song info | yes | |
| Only the ArUco marker | yes | always |

A marker card never names the song: players see it when they scan the marker.

The marker of a deck card is the number of the card, so it stays right when the deck gets another playlist. A photo scan started from a deck card looks in that deck, any other scan in the song's playlist.

There are 200 markers in `vendor/assets/aruco`. Later songs get a card with the info. Drawing: `app/services/qr_cards/card_front.rb`.

## Invite only

**Settings > Accounts > Invite only** decides who can make an account. On (the start): only with an invitation link that works. Off: everybody. People who have an account sign in as before, and joining a room with its code never needs one.

Two kinds of links let somebody in:

- **General** (`group_id` is empty): an account and nothing more. Made by admins under Invitations, or by anybody with "Invite new people" (`users.invite_new`) from their account menu.
- **Of a group**: an account and a place in the group. Made by admins, or by members with "Invite people to the group" (`users.invite`).

The link is checked when the form opens, when it is sent, and once more when the address is verified. The last check is the one that counts the use, so a mistyped address costs nothing and a link for one person makes one account. `Accounts::Verify` is the only way to verify a new account; a forgotten password goes through it too. Never call `user.confirm` elsewhere.

A missing or empty setting counts as on. Accounts made while it was off, and not verified yet, can still be verified.

## Invitation links

`/invite/<key>-<signature>`: 16 random characters and an HMAC made with the app's secret. The table holds only the key, so a copy of the database opens nothing. Opening a link changes nothing; joining needs a click or a sign-in after it.

- One use per person. Somebody who was removed can't come back with the same link.
- Uses are counted under a lock, so the last place can't be taken twice.
- With email addresses set, only an account with that verified address gets in.
- Links made by a member give no more than the role every new member gets, last 7 days, and stop when that member may not invite any more.
- Changing `SECRET_KEY_BASE` ends all links.

## History

`AccessEvent` keeps who changed what, with the names of that day. Lines can't be changed. Never put a link or key into the details.

## For the owner's assistant (MCP)

`GET /api/access/groups`, `/api/access/users` and `/api/access/user?who=` answer with JSON and only read. They need `ACCESS_API_TOKEN` (at least 32 characters) as a Bearer token and answer 404 when it is not set. The Riga Weekend server offers them as `list_blindjam_groups`, `list_blindjam_users` and `get_blindjam_user_access`; there it is `BLINDJAM_URL`, `BLINDJAM_TOKEN` (the same token) and `BLINDJAM_LOGINS`.

## What it does not do

- It takes no payments. An admin gives people their tier, with an end date if needed.
- An import that is already running finishes when the permission is taken away.
- Somebody who downloaded cards keeps the file.
- Daily limits count the last 24 hours, not calendar days.

## The tester demos

Admin → Tester demos lists them. Each is one song and can be switched on, off or deleted on its own; the groups that may play
are the same for all. The page is `/demo`: it plays the song that is open, or lets testers choose when there are several.

- The groups there are ordinary rules: ticking one gives it `demo.play`, taking the tick away removes it. A block for one
  person works too. The permission doesn't depend on the tier, so nobody needs a subscription for it, and it opens
  nothing else: no playlist, no import, no other song.
- Every request asks again: the page, each part of the sound and the answer. Having the link is not enough.
- Testers hear the whole song. It arrives in pieces, so it starts before all of it is there. The page never holds the title or the track's token; the
  answer comes from `POST /demo/:id/reveal` after a guess.
- Only songs of the admin's own playlists that are split into parts can be chosen. If the song is deleted, testers see
  that there is nothing to play.
- While one is off only admins can open its own address (`/demo/:id`). Testers are sent to the ones that are on.
- Deleting a demo leaves the song alone. Every change is in the history.
