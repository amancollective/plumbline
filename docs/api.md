# Plumbline API

All addresses are on your own Plumbline server. When `PLUMBLINE_API_KEYS` is set, send a key with every request as `Authorization: Bearer YOUR_KEY` (or `?key=YOUR_KEY` in a link).

## `POST /v1/check` or `GET /v1/check`

Checks one lead. Send the fields as JSON, as a form, or in the link.

| Field | What it is |
| --- | --- |
| `email` | An email address. |
| `phone` | A phone number. Start it with `+` and the country code, or send `country`. |
| `country` | Two letters, like `US` or `GB`, used when `phone` has no country code. |
| `domain` | A company's domain, like `acme.com`. When left out, a work email's domain is used. |
| `company` | Send `false` to skip reading the company website. |

Send at least one of `email`, `phone` and `domain`.

### The answer

```json
{
  "result": "valid",
  "email": { ... },
  "phone": { ... },
  "company": { ... }
}
```

`result` is the weakest of the email and phone results: `invalid`, then `unknown`, then `risky`, then `valid`. With only a domain, it's `valid` when the company was found and `unknown` otherwise. Only the parts you asked about are included.

### `email`

| Field | What it means |
| --- | --- |
| `result` | `valid`, `risky`, `invalid` or `unknown`. |
| `reason` | A sentence you can show the person, like "This might be a typo. Did you mean maya@gmail.com?" |
| `address` | The address, tidied: spaces trimmed and the domain in lower case. |
| `syntax` | Whether the address is written in a form mail systems accept. |
| `suggestion` | A likely intended address when the domain looks like a typo, or `null`. |
| `mail_server` | Whether the domain receives email. `null` when the lookup failed. |
| `mx` | Up to three of the domain's mail servers, most preferred first. |
| `disposable` | Whether the domain is a known throwaway inbox service. |
| `free` | Whether it's from a free provider like Gmail or Outlook. |
| `role` | Whether it reaches a team or role (`sales@`, `info@`) rather than a person. |
| `mailbox` | Always `not checked`. See the README for why. |

What gives which result:

- **invalid:** the address isn't written correctly, or its domain can't receive email.
- **risky:** a throwaway inbox, or the domain looks like a typo of a common provider.
- **unknown:** the domain lookup failed just now. Try again later.
- **valid:** everything else. Team and free addresses are valid, with `role` or `free` set.

### `phone`

| Field | What it means |
| --- | --- |
| `result` | `valid`, `risky` (premium rate) or `invalid`. |
| `reason` | A sentence you can show the person. |
| `e164` | The number in the standard international form, like `+14155552671`. Store this one. |
| `international`, `national` | The number written for people, like `+1 415 555 2671` and `(415) 555-2671`. |
| `country` | Two-letter country, when the number belongs to one. |
| `calling_code` | Like `+1`. |
| `line_type` | `mobile`, `landline`, `landline or mobile`, `toll free`, `internet (VoIP)`, `premium rate`, `shared cost` or `unknown`. Some countries, including the US and Canada, don't separate mobiles from landlines. |
| `extension` | An extension, when one was given. |

### `company`

| Field | What it means |
| --- | --- |
| `result` | `found` (with a name), `website only`, `not found`, `skipped` (throwaway email) or `invalid`. |
| `domain` | The domain that was read. |
| `website` | The page that answered, after redirects. |
| `redirected_to` | The domain it moved to, when the site sends visitors elsewhere. |
| `name`, `description`, `language` | What the homepage says about itself. |
| `icon` | The site's icon. |
| `social` | Links to its `linkedin`, `x`, `facebook`, `instagram`, `github` and `youtube` pages, when the homepage has them. |

## `POST /v1/check/batch`

Checks up to 100 leads, five at a time. Send `{"items": [{"email": "..."}, {"phone": "...", "country": "GB"}]}`. You get `{"count": 2, "results": [...]}`, in the same order. Websites on `PLUMBLINE_PUBLIC_ORIGINS` can't use batches.

## `GET /health`

Says whether the server is up: `{"ok": true, "name": "plumbline", "version": "1.0.0", "keys_required": true}`.

## Errors

Errors come back as `{"error": "..."}` with a status code:

| Code | Why |
| --- | --- |
| `400` | Nothing to check, or the JSON has a mistake. |
| `401` | No key, or a key the server doesn't know. |
| `413` | The request is over 512 KB. |
| `429` | Too many checks in the last minute. Wait as long as `Retry-After` says. |
