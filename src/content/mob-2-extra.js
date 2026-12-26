/* Beginner-friendly extras for the mobile lessons in src/lessons/mob-2.js: plain strings only. */
export default {
  'mob-push': {
    tldr: 'Your server never talks to the phone directly. It hands each push to Apple (APNs) or Google (FCM), and the phone OS decides whether to show it, wake your app, hold it or drop it.',
    analogy: 'It is like sending a letter through the post office. You know the post office accepted it, but not when it arrived, and the household may only keep the latest newspaper, not every copy.',
    ideas: [
      { t: 'Device tokens', d: 'The app registers with the push service and gets a token, a kind of address (Firebase now uses an installation ID). It uploads the token to your server, which uses it to target that one install.' },
      { t: 'Visible vs silent', d: 'A visible push shows text without running your code. A silent or data push shows nothing and wakes your app briefly to sync, if the OS allows it.' },
      { t: 'Collapse keys', d: 'Messages with the same collapse key replace each other while they wait. On Android it works for data messages only. Good for a score or an unread count, wrong for chat messages.' },
      { t: 'Best effort only', d: 'Doze, power saving, throttling, force-quit, time to live and dead tokens can all stop a push. The app must sync from your server anyway.' }
    ],
    read: [
      { c: 'red', t: 'Red balls are requests going out: registering and uploading the token. An outlined red ball is a rejection, such as 410 Unregistered.' },
      { c: 'slate', t: 'Blue balls are replies: the new token, and the quick 200 that means the push service accepted a message.' },
      { c: 'gold', t: 'Gold balls are push messages. Gold cubes next to the push service are messages being held until the phone can take them.' },
      { c: 'ink', t: 'The cards on the phone screen are what the user or the app saw: blue cards are visible alerts, plain cards are silent syncs, red cards were dropped.' }
    ],
    walk: [
      'The phone registers with the push service and receives a token.',
      'The phone uploads the token to your server, which starts sending every 3 seconds.',
      'Each push goes server to push service, which replies 200 at once, then on to the phone.',
      'Depending on the device state the push is shown, wakes the app, waits as a gold cube, or is dropped.',
      'Waiting messages with the same collapse key replace each other; old ones expire after their time to live.',
      'After an uninstall, the next send is rejected and the server deletes the token.'
    ],
    try: [
      'Set Device state to Offline, press Burst of 10, then go back to foreground. With the collapse key on, only one message arrives and Collapsed jumps by 9.',
      'Choose Silent / data with the app in background on iOS. The silent budget runs out and the rest wait or expire.',
      'Press Uninstall / reinstall. Watch the red rejection go back to the server and Tokens removed go up.',
      'Pick App force-quit and compare iOS and Android: iOS still shows visible alerts, Android delivers nothing.'
    ],
    complexity: [
      ['Payload size', 'about 4 KB on APNs and FCM'],
      ['Silent pushes on iOS', 'no more than 2 or 3 an hour'],
      ['FCM time to live', 'up to 28 days'],
      ['Stored while offline', 'APNs: 1 per app, FCM: up to 100']
    ],
    pitfalls: [
      'Putting the real data in the push. Payloads are small and may never arrive; send an ID and let the app fetch from your server.',
      'Never deleting dead tokens. Clean them up when APNs says Unregistered or FCM says UNREGISTERED.',
      'Using silent pushes for anything that must happen on time. The OS treats them as hints and may delay or skip them.'
    ],
    quiz: [
      { q: 'What does a 200 reply from APNs or FCM tell your server?', options: ['The user read the notification', 'The push service accepted the message', 'The phone displayed it', 'The app ran its handler'], a: 1, why: 'It only means accepted. Neither service sends your server a receipt for each push.' },
      { q: 'Ten score updates share one collapse key while the phone is offline. What does the user get when it reconnects?', options: ['All ten', 'None of them', 'The first one', 'Only the newest one'], a: 3, why: 'Each newer message with the same key replaces the older one still waiting, so only the latest is delivered.' },
      { q: 'Which push is most likely to be delayed or skipped by the OS?', options: ['A silent background push', 'A visible high priority alert', 'A push to a phone in the foreground', 'A push with a short title'], a: 0, why: 'Silent pushes are rationed to save battery, especially in the background or while the phone is idle.' },
      { q: 'What should the server do when a send returns Unregistered?', options: ['Retry every minute', 'Send by email instead', 'Delete that token', 'Ask the push service for a new token'], a: 2, why: 'The token will never work again, usually because the app was removed. Delete it and wait for the app to upload a new one.' }
    ]
  },

  'mob-releases': {
    tldr: 'A mobile release cannot be rolled back. You ship slowly through store review and a gradual rollout, switch risky features with remote flags, and force updates only as a last resort.',
    analogy: 'It is like a car recall. Cars already sold stay on the road; you can stop selling the model, send a message telling drivers to avoid a feature, or require a repair before the next service.',
    ideas: [
      { t: 'Review and gradual rollout', d: 'Each build is reviewed, then reaches a growing share of users. Apple uses a fixed 7-day schedule; on Google Play you pick the percentage yourself.' },
      { t: 'Pause is not rollback', d: 'Pausing or halting stops new users from getting the version. Users who already have it keep it until you ship a fixed build.' },
      { t: 'Remote flags', d: 'New code ships switched off and is turned on from a server. Turning it off again is the kill switch, and it needs no new release.' },
      { t: 'Minimum version', d: 'A minimum supported version in remote config makes old apps show an update required screen. Only force a version the store gives to everyone.' }
    ],
    read: [
      { c: 'muted', t: 'Grey squares are users on the oldest version, 4.1. Each square is one user out of 120.' },
      { c: 'slate', t: 'Blue squares are on 4.2, the current version. Blue balls from the store are update downloads.' },
      { c: 'gold', t: 'Gold squares run the new release, 4.3. Gold balls from Remote config carry a changed flag to an app.' },
      { c: 'red', t: 'Red, raised squares crashed in the last day. Outlined red balls are crash reports, and dashed squares are blocked by a forced update.' }
    ],
    walk: [
      'Your team submits build 4.3, which contains a crash bug, and it waits in store review.',
      'After review the rollout starts at 1% and grows; only users in the rollout who update get it.',
      'Users on 4.3 with the feature flag on start to crash, and crash-free users falls.',
      'Many users never update, so 4.1 and 4.2 stay on screen for a long time.',
      'Turning the flag off reaches apps as they fetch config, and the crashes fade out.',
      'Time to mitigate stops once no user can hit the bug any more.'
    ],
    try: [
      'Wait for the first red squares, then untick New feature on. Watch gold flag packets spread and the crashes stop over about half a day.',
      'Switch Store to Google Play, then press Increase rollout a few times and Pause / resume rollout to halt it.',
      'Untick Next build has a crash bug, press Ship next version, then Force update once the fix is available to everyone.'
    ],
    complexity: [
      ['App Store phased release', '1, 2, 5, 10, 20, 50, 100% over 7 days'],
      ['Phased release pause', 'up to 30 days in total'],
      ['Store review', 'often within a day, plan for more'],
      ['Config fetch', 'typically at launch and every few hours']
    ],
    pitfalls: [
      'Treating a halt as a rollback. Users who already updated keep the broken build until a new version reaches them.',
      'Putting new code outside a flag. A kill switch only helps if the risky path checks the flag, and the flag loads before the crash.',
      'Forcing an update to a version that is only staged to a few percent. Most users cannot install it and get locked out.'
    ],
    quiz: [
      { q: 'What happens to users who already installed a version when you halt its rollout?', options: ['They are rolled back automatically', 'The app is removed', 'They get the previous version at next launch', 'They keep that version'], a: 3, why: 'Halting only stops new users from getting it. The fix is a new build with a higher version number.' },
      { q: 'What is the fastest way to stop a crash in a feature that is behind a remote flag?', options: ['Turn the flag off', 'Ship a hotfix build', 'Halt the rollout', 'Email the users'], a: 0, why: 'Flipping the flag needs no review or update; apps pick it up on their next config fetch.' },
      { q: 'How does the App Store phased release choose its percentages?', options: ['You set any percentage', 'It is based on crash rates', 'It follows a fixed 7-day schedule', 'It releases by country'], a: 2, why: 'Apple uses 1, 2, 5, 10, 20, 50 and 100% over seven days. You can pause it or release to everyone.' },
      { q: 'Why must your backend keep supporting old app versions?', options: ['Stores require it', 'Many users never update', 'Old versions are faster', 'It saves storage'], a: 1, why: 'Users update slowly or not at all, so old clients keep calling your API for months.' }
    ]
  },

  'mob-feed': {
    tldr: 'An infinite feed stays fast by rendering only the rows near the screen, loading the next page with a cursor before you reach the end, and prefetching sized images into a bounded cache.',
    analogy: 'It is like a conveyor belt sushi bar: a few plates are reused all day, the kitchen sends more before the belt runs empty, and nobody stacks every plate ever served on the table.',
    ideas: [
      { t: 'Virtualization', d: 'Only rows on screen plus a small buffer get real views. Views that scroll away are reused for new rows, as RecyclerView, LazyColumn and UICollectionView do.' },
      { t: 'Cursor pagination', d: 'The server returns an opaque next cursor. Asking for items after it never repeats or skips posts when new ones are added at the top.' },
      { t: 'Prefetching', d: 'The next page and upcoming images are requested a few rows early, so the user does not hit a spinner or blank squares.' },
      { t: 'Frame budget', d: 'At 60 Hz each frame has 16.7 ms. Binding a row must be cheap, or frames are dropped and scrolling stutters.' }
    ],
    read: [
      { c: 'red', t: 'Red balls are page requests with the cursor. An outlined red ball is a request that got lost; a red Retry row appears at the end.' },
      { c: 'slate', t: 'Blue balls are pages of posts coming back from the feed API.' },
      { c: 'gold', t: 'Gold balls are image fetches from the CDN. A gold square on a row means its image is ready; a dark square means it is still blank.' },
      { c: 'muted', t: 'Faint flat rows are loaded data with no view. With virtualization off, every loaded row keeps a real view instead.' }
    ],
    walk: [
      'The first page loads and the feed starts scrolling through the six visible rows.',
      'Rows that leave the buffer lose their view; the view number shows it being reused for a new row.',
      'When the remaining loaded rows drop to the prefetch distance, a request with the cursor goes out.',
      'Images for the next rows are fetched ahead, so most rows arrive with a gold image square.',
      'On a lost request a retry row appears, and the list retries with backoff.'
    ],
    try: [
      'Untick Virtualize the list and let it run. Rows rendered, memory and dropped frames all keep growing.',
      'Set Prefetch distance to 0 and Network to Slow 3G. Blank images and spinner time climb quickly.',
      'Pick Flaky network and click the red Retry row when it appears.',
      'Raise Scroll speed to 12 with Wi-Fi, then with 4G, and compare blank images seen.'
    ],
    complexity: [
      ['Views with virtualization', 'visible rows + small buffer, constant'],
      ['Views without it', 'grows with every loaded row'],
      ['Frame budget', '16.7 ms at 60 Hz, 8.3 ms at 120 Hz'],
      ['Default prefetch (Android Paging)', 'one page ahead']
    ],
    pitfalls: [
      'Using offset pagination on a live feed. New posts shift the offsets, so users see repeats or miss posts.',
      'Downloading full-size images for small thumbnails. Ask the CDN for the size the row shows and cache decoded images with a limit.',
      'Throwing away loaded rows when one page fails. Keep the list and show a retry row at the end.'
    ],
    quiz: [
      { q: 'What does list virtualization keep in memory?', options: ['Views for rows near the screen only', 'Every row ever loaded, as views', 'Only the images', 'Nothing until the user stops scrolling'], a: 0, why: 'Views exist for the visible rows plus a small buffer and are reused, so the count stays flat.' },
      { q: 'Why do new posts at the top cause duplicates with offset pagination?', options: ['The cache is stale', 'Every existing post moves down by the number of new posts', 'Cursors expire', 'Images load twice'], a: 1, why: 'Offset 20 now points at posts you already saw. A cursor marks the last item seen, so nothing repeats.' },
      { q: 'What does a larger prefetch distance trade off?', options: ['Less memory for more CPU', 'Faster review for slower startup', 'Smaller pages for more requests', 'Fewer spinners for more data that may never be read'], a: 3, why: 'Loading earlier hides network delay, but users who stop scrolling never see what was fetched.' },
      { q: 'How long is one frame at 60 Hz?', options: ['1 ms', '8.3 ms', '16.7 ms', '33 ms'], a: 2, why: 'One second divided by 60 frames is about 16.7 ms. Work longer than that drops a frame.' }
    ]
  }
};
