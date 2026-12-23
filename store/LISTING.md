# Store listing

Copy each block into the matching field. Field names may differ slightly in the dashboard.

## Store listing tab

**Name and summary** come from the package: "Chapter Desk" and "Turn a timestamped transcript you supply into a local, searchable chapter list."

**Description**

```
Chapter Desk turns a timed transcript you supply into a draft chapter list you can search, edit and copy.

Paste a transcript with times, or drop in an SRT or WebVTT caption file. Chapter Desk suggests where topics change and names each part with words from the transcript.

WHAT YOU CAN DO
• Choose fewer or more chapters
• Search the transcript. If nobody said your exact words, the nearest parts are listed
• Rename, move, add, merge and delete chapters, with undo and redo
• Copy the list, or download it as text
• Open it from a YouTube video and each chapter links to that moment
• Check the list against YouTube's rules for chapters in a description

GOOD TO KNOW
• You need a transcript with times. Chapter Desk does not download captions or videos from YouTube or anywhere else.
• Chapters are a draft. In our tests on real podcasts, about a third matched the publisher's own chapters within 30 seconds. Check each start before you share it.
• It suggests chapters even if a recording stays on one topic.
• The tests used English podcasts. Other languages have not been measured.
• The language model is included, so the download is about 90 MB. It can use 1 to 2 GB of memory while it runs. You can turn it off.

PRIVACY
Your transcript is read on your device. It is never sent anywhere and never saved. If you press Save, the video ID, chapter times and titles, and the date stay in this browser until you delete them. No account, no ads, no tracking.

Chapter Desk is an independent, open source project. It is not made or endorsed by YouTube or Google.
```

**Category:** Tools, or the closest match offered. **Language:** English.

**Images** (`store/images/`): the icon comes from the package. Screenshots `1-paste` to `5-export` in order. Small tile `promo-440x280`. Marquee `marquee-1400x560` (optional).

**Homepage:** https://github.com/sogoyalz/chapter-desk
**Support:** https://github.com/sogoyalz/chapter-desk/issues
**Mature content:** No

## Privacy tab

**Single purpose**

```
Turn a timed transcript the user supplies into a chapter list they can search, edit and copy.
```

**Why activeTab**

```
When the user clicks the toolbar button, Chapter Desk reads the address of that tab to find the YouTube video ID. It uses the ID to link each chapter to its moment in the video. It does not read the page. On other sites it opens without a video.
```

**Why storage (optional)**

```
Requested only when the user presses "Save on this device". It keeps the video ID, chapter times and titles, version labels and the date in this browser. The transcript is not stored. "Delete all saved chapters" removes the data and gives the permission back.
```

**Remote code:** No. All JavaScript and WebAssembly is in the package. The model is a data file, also in the package. The security policy allows connections to the extension itself only.

**Data usage.** Nothing leaves the device and the developer receives nothing, so our reading is that no collection category applies. From January 2027 this becomes the box "I do not collect any user data". Handling on the device still has to be disclosed, which the policy, the description and the page itself do. You make this statement, so read the form's own definitions first.

**Certifications:** all true for version 0.4.1. Data is not sold, not used for anything unrelated, and not used for credit decisions.

**Privacy policy:** https://github.com/sogoyalz/chapter-desk/blob/main/PRIVACY.md

## Distribution tab

Free. Choose the regions. **Suggested visibility for the first version: Unlisted**, so only people with the link can install it while five people try it.

## Test instructions

```
No account is needed.

1. Open any YouTube video and click the Chapter Desk button. A page opens in a new tab.
2. Paste the text below into the page. Chapters appear at 00:00, 02:00 and 04:00 within a few seconds.
3. Type "ticket price" in the search box.
4. Click a time to open the video there. The sample text does not belong to your video, so only the time will match.

0:00 Trailer teaser breakdown, trailer ka first shot
0:30 Trailer teaser breakdown aur camera
1:00 Trailer teaser breakdown, hero reveal
1:30 Trailer teaser breakdown, last shot
2:00 Cricket stadium tickets and seating
2:30 Cricket stadium tickets ka price
3:00 Cricket stadium tickets sold out
3:30 Cricket stadium tickets online
4:00 फिल्म संगीत गाना और धुन
4:30 फिल्म संगीत गाना और आवाज
5:00 फिल्म संगीत गाना और ताल
5:30 फिल्म संगीत गाना और सुर

The WebAssembly file is ONNX Runtime Web. It runs the packaged language model on the device. The extension makes no network requests.
```
