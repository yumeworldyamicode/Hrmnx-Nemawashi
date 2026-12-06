# Nemawashi Radio

Standalone Nemawashi-operated radio station management service served from `nemawashi.hrmnx.site/radio`. This is not registered as a Nemawashi app.

## Capabilities
- Create and edit stations with name, URL slug, description, genre, profile artwork and banner.
- Select In-Home songs and artists for station rotation.
- Add public InDesign DEMs as special features.
- Schedule In-Home Artist highlights by weekday.
- Publish or keep stations as drafts. Published stations are intended for discovery on Clear's home page.

## Database
Uses the shared Nemawashi Supabase project and the `nemawashi_radio_*` tables. Apply the `database/nemawashi-radio.sql` migration before deploying this page.

## Access
Station owners can manage their own stations. Published station records and their public configuration are readable without signing in. The shared Supabase Auth session is used for ownership.
