# Nemawashi Luna

Nemawashi Luna is the staff-only tutorial authoring workspace served at `nemawashi.hrmnx.site/luna/`.

## Tutorial authoring

- Create and edit tutorials for Hrmnx services, beginning with Clear.
- Save tutorials as drafts or publish them. Published tutorials receive a public shareable URL at `tutorial.html?slug=<slug>`.
- Build a tutorial from ordered slides.
- Each slide supports a heading, body text, an optional numbered step, one image, image placement (left or right), and an appearance theme (Clear or Luna).
- Reorder slides, remove slides, replace images, and edit text at any time.
- Images are stored in the shared Supabase Storage bucket `nemawashi-luna-images`.

## Database

The workspace uses the shared Nemawashi Supabase project and these tables:

- `nemawashi_luna_tutorials`
- `nemawashi_luna_slides`

The schema and RLS policies are in `database/nemawashi-luna.sql`. Published tutorial content is readable publicly; creating, editing, and deleting tutorials and uploading images require a signed-in staff profile (`profiles.is_staff = true`).

## Files

- `index.html` - workspace and tutorial editor
- `luna.css` - Nemawashi-styled interface
- `luna.js` - authentication, slide editing, uploads, persistence, and published-link controls
- `tutorial.html`, `tutorial.css`, `tutorial.js` - public tutorial presentation with vertical slide navigation
- `database/nemawashi-luna.sql` - database and storage setup
