# Ready for the Chrome Web Store?

**No.** It is safe and stable enough to submit, but too weak to recommend publicly.

| Target | Result | Met? |
|---|---|---|
| F1 at least 75% within 30 s | 30–38% | No |
| At most 1 false chapter an hour | 3.4–5.8. "Fewer": 1.4–2.3 | No |
| At least 85% useful titles | Not judged by people | Unknown, unlikely |
| Under 5% misleading titles | Not judged by people | Unknown |
| At least 85% find the right moment | No user test yet | Unknown |
| No crash or lost work in tests | None in the final runs | Yes |
| Nothing leaves the device | Enforced and tested | Yes |

## Privacy and security

- Required permission: `activeTab`. Optional: `storage`, asked for on Save and given back on Delete all.
- No remote code, network calls, unsafe HTML or `eval` in our code. The package check enforces this.
- Model and runtime files are checked against SHA-256 sums.
- Saved data holds times, titles and the video ID. Titles can repeat a few transcript words.

## Store requirements

Read on 23 December 2026. Check again before submitting.

- Listing text, images, privacy answers and a checklist are in `store/`. Not submitted.
- A public privacy policy address will be required ([December 2026 update](https://developer.chrome.com/blog/cws-updates-dec-2026)). `PRIVACY.md` on GitHub serves.
- Handling on the device must be disclosed ([FAQ](https://developer.chrome.com/docs/webstore/program-policies/user-data-faq)). The policy, the listing and the page do so.
- Single purpose and the narrowest permissions ([policies](https://developer.chrome.com/docs/webstore/program-policies/policies)). Met.

**Main risk:** the store rejects items that help people download YouTube content. We found [one report](https://groups.google.com/a/chromium.org/g/chromium-extensions/c/K17UE-7Bjgs) of such a rejection for an extension that copied transcripts, among other things. Chapter Desk does not fetch any, and says so. The listing must not suggest otherwise. "for YouTube" was dropped from the name in 0.4.1 because of YouTube's branding rules.
