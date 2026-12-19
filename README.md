<p align="center">
  <picture>
    <source media="(prefers-color-scheme: light)" srcset="assets/brand/plumbline-logo-on-light.svg">
    <img src="assets/brand/plumbline-logo.svg" alt="Plumbline" width="300">
  </picture>
</p>

<p align="center"><b>One API call to know if a lead is real.</b><br>Check an email, a phone number and a company website in one request, on a server you host yourself.</p>

<p align="center">
  <a href="https://amancollective.github.io/plumbline/"><b>See it and try an email</b></a> ·
  <a href="#how-it-works">How it works</a> ·
  <a href="#host-your-own">Host your own</a> ·
  <a href="docs/api.md">Full API</a>
</p>

## What it does

Every form on a website lets junk in: typos, throwaway inboxes, numbers that ring nowhere. It lands in your CRM, your sales team calls it and your emails bounce. Plumbline checks each lead the moment it's typed, so you can stop it at the form or flag it before it reaches anyone.

- **Email:** catches typos and suggests the fix (`maya@gmial.com` → `maya@gmail.com`), checks the domain can receive email, spots throwaway inboxes from a list of over 120,000 domains, and marks team addresses like `sales@` and free ones like Gmail.
- **Phone:** says whether a number is valid for its country, what kind it is (mobile, landline, toll free, internet or premium rate) and gives it in standard formats.
- **Company:** reads the company's own homepage for its name, description, language and social profiles. No data provider and no extra key.
- **Plain answers.** Every result is `valid`, `risky`, `invalid` or `unknown`, with a reason you can show the person who filled in the form.
- **Yours.** It runs on your own server, so the leads you check go nowhere else.

## How it works

Send any of `email`, `phone` and `domain` to `/v1/check`:

```bash
curl https://your-plumbline.example.com/v1/check \
  -H "Authorization: Bearer YOUR_KEY" \
  -d email=maya@gmial.com \
  -d phone="+1 415 555 2671"
```

You get back:

```json
{
  "result": "risky",
  "email": {
    "result": "risky",
    "reason": "This might be a typo. Did you mean maya@gmail.com?",
    "suggestion": "maya@gmail.com",
    "mail_server": true,
    "disposable": false,
    "free": false,
    "role": false,
    "mailbox": "not checked"
  },
  "phone": {
    "result": "valid",
    "reason": "Valid landline or mobile number in US.",
    "e164": "+14155552671",
    "national": "(415) 555-2671",
    "country": "US",
    "line_type": "landline or mobile"
  }
}
```

The overall `result` is the weakest of the email and phone results. With a work email, Plumbline also reads the company website from the address's domain; send `company=false` to skip that.

You can send the settings as a link (`GET /v1/check?email=...`), as a form, or as JSON. To check up to 100 leads at once, send `{"items": [...]}` to `/v1/check/batch`. The [full API guide](docs/api.md) lists every field.

### On a website form

To check an address as someone types it, list your website in `PLUMBLINE_PUBLIC_ORIGINS` (see [settings](#settings)). Your site can then call Plumbline from the visitor's browser without a key, one lead at a time, with a lower limit per visitor:

```js
const res = await fetch('https://your-plumbline.example.com/v1/check', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ email: form.email.value }),
});
const { email } = await res.json();
if (email.suggestion) showHint(`Did you mean ${email.suggestion}?`);
```

Never put your API key in a web page. Anyone can read it there.

### What Plumbline doesn't do

It doesn't connect to mail servers to ask whether a mailbox exists. Many servers block or blacklist anyone who does, most hosting companies block the port it needs, and large providers like Gmail answer "yes" to everything anyway. So `mailbox` is always `not checked`, and a `valid` email means the address is written correctly and its domain receives mail.

## Host your own

Plumbline is a small Node.js server with no database. Pick whichever way suits you.

### Render, in a few clicks

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/amancollective/plumbline)

1. Press the button and sign in to Render (a free account is fine).
2. Press **Apply** or **Deploy**. Render makes a random API key for you.
3. When it's ready, open your service in Render, go to **Environment** and copy the value of `PLUMBLINE_API_KEYS`. That's your key.
4. Open your service's address followed by `/health`. If you see `"ok": true`, it's working.

Render's free plan goes to sleep when nobody uses it for a while, so the first check after a quiet spell can take up to a minute. A paid plan keeps it awake, which you'll want for a live form.

### Docker

```bash
docker build -t plumbline https://github.com/amancollective/plumbline.git
docker run -p 8080:8080 -e PLUMBLINE_API_KEYS=pick-a-long-random-key plumbline
```

Any service that runs Docker images, like Fly.io, Railway or your own server, can run it the same way.

### Vercel

Import this repository in Vercel, add `PLUMBLINE_API_KEYS` under **Environment Variables**, and deploy. `vercel.json` sets up the addresses.

### On your own computer

You need [Node.js](https://nodejs.org) 22 or newer.

```bash
git clone https://github.com/amancollective/plumbline.git
cd plumbline
npm install
npm start
```

Open http://localhost:8080 for the documentation page with a tester already pointed at your computer.

## Settings

Set these as environment variables. All are optional, but set a key before putting Plumbline online.

| Variable | What it does |
| --- | --- |
| `PLUMBLINE_API_KEYS` | One or more keys, separated by commas. When set, every request needs one, as `Authorization: Bearer KEY`. Without it, anyone who finds your server can use it. |
| `PLUMBLINE_PUBLIC_ORIGINS` | Websites whose pages may check one lead at a time without a key, like `https://acme.com,https://www.acme.com`. |
| `PLUMBLINE_RATE_LIMIT` | Checks a minute for each key. The default is `120`. |
| `PLUMBLINE_PUBLIC_RATE_LIMIT` | Checks a minute for each visitor of a listed website. The default is `20`. |
| `PLUMBLINE_TRUST_PROXY` | Set to `1` when Plumbline sits behind a proxy (Render, Fly.io, nginx), so limits count each visitor rather than the proxy. Render and Docker set it for you. |
| `PORT` | The port to listen on. The default is `8080`. |

## Questions

**How accurate is it?** Syntax, typos, throwaway inboxes, phone rules and mail servers are reliable. Company details are only as good as the company's own homepage. Plumbline never guesses: when it can't tell, it says `unknown`.

**Is it safe to let it read websites?** It only reads homepages, refuses private and internal addresses (so it can't be used to reach your own network), stops after 5 seconds and reads at most 512 KB.

**Can I keep the throwaway list up to date?** Yes. It comes from the [`disposable-email-domains`](https://github.com/ivolo/disposable-email-domains) package. Run `npm update` and restart.

**Is it free?** Yes. Plumbline is open source, with no paid version of this code. Hosting may cost something depending on where you run it.

## Want help?

Plumbline is made by **Aman Dudeja**. If you'd like it set up on your forms and CRM, or lead checks built for your team, get in touch at **[amandudeja.com](https://amandudeja.com)**.

## Licence

Plumbline is released under the [GNU Affero General Public Licence, version 3](LICENSE). You can use it, change it and run it for yourself or your company. If you offer a changed version as a service to other people, you need to share your changes under the same licence. That keeps improvements to a hosted service open for everyone.

The fonts are under the SIL Open Font Licence (see [site/fonts](site/fonts/README.md)). The phone rules come from [libphonenumber-js](https://gitlab.com/catamphetamine/libphonenumber-js) (MIT) and the throwaway list from [disposable-email-domains](https://github.com/ivolo/disposable-email-domains) (MIT). The Plumbline name and logo identify this project; see [docs/brand.md](docs/brand.md) for how to use them.

## Contributing

Bug reports, ideas and fixes are welcome. Start with [CONTRIBUTING.md](CONTRIBUTING.md).
