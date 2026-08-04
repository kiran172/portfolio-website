# Kiran Kanth Oguri — Portfolio

Static site. No build step, no dependencies, no server code. Every file in this folder is deployable as-is.

## Files

```
index.html      Home — hero, toolkit, experience timeline, featured projects
projects.html   Full case studies (MemoryBridge, CodeBlue, Capstone, eyeSpeak, Timetable)
about.html      Bio, full experience, education, skills, certifications
404.html        Not-found page
style.css       All styling and design tokens
script.js       Mobile nav toggle + scroll reveal
favicon.svg     Node-graph mark
Kiran_Kanth_Oguri_Resume.pdf   Linked from Download Resume buttons
```

## Run locally

Open `index.html` directly in a browser, or serve the folder:

```bash
python3 -m http.server 8000
# then open http://localhost:8000
```

## Deploy to InsForge

InsForge static hosting serves whatever you upload as the site root, so:

1. Zip the **contents** of this folder — not the folder itself. `index.html` must sit at the top level of the archive.
2. In your InsForge project, open the static hosting / deploy section and upload the zip.
3. Set the entry point to `index.html` if prompted.
4. If InsForge exposes a custom 404 setting, point it at `404.html`.

If InsForge deploys from a Git repo instead of a zip upload, push this folder to a GitHub repo, connect it, and set:
- Build command: *(leave empty)*
- Output / publish directory: `/` (repo root)

No environment variables or API keys are needed — nothing in this site calls an external API.

## Alternative hosts (all free, all work with zero config)

- **GitHub Pages** — push to a repo, Settings → Pages → deploy from `main` branch, root folder.
- **Netlify** — drag this folder onto app.netlify.com/drop.
- **Vercel** — `vercel` in this directory, accept the defaults.
- **Cloudflare Pages** — connect the repo, leave build command empty, output directory `/`.

## Custom domain

Once deployed, point an A/CNAME record at whatever host you land on. Then update the `og:url` meta tags in each HTML file to your real domain so link previews resolve correctly.

## Before you publish — quick checklist

- [ ] Replace the Timetable project description with the actual AI feature details
- [ ] Confirm the resume PDF is the version you want public (it lists your phone number and personal email)
- [ ] Add real screenshots to the project case studies if you have them
- [ ] Update `og:url` meta tags with your live domain
