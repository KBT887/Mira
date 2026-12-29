# Android study, visual evidence

The seven lessons in [platform.json](platform.json) were checked against the original frames and official guidance on 28 December 2026. Both talks are from Android Developers. The study used muted video, 28 and 48 sampled frames respectively, and close-ups at each cited point. Caption requests returned HTTP 429 and the alternative transcript source returned 404. No transcript or audio was reviewed. Use visual evidence only. The design checks in the lessons are proposed applications of the visible examples, with no user testing claimed.

## [Material You in Compose apps](https://www.youtube.com/watch?v=xS4GpdIQUEo) (343 s)

[Material 3 in Compose](https://developer.android.com/develop/ui/compose/designsystems/material3) corroborates paired color roles, type scale and Android 12+ dynamic color with fallbacks.

- [1:56](https://www.youtube.com/watch?v=xS4GpdIQUEo&t=116s) shows Primary with On Primary and Error with On Error.
- [2:08](https://www.youtube.com/watch?v=xS4GpdIQUEo&t=128s) shows displayLarge, titleMedium and bodySmall.
- [2:57](https://www.youtube.com/watch?v=xS4GpdIQUEo&t=177s) shows dynamic light and dark branches and a comment naming the fallback schemes.

## [Building UI with the Material 3 adaptive library](https://www.youtube.com/watch?v=xPUZENis4gc) (1101 s)

See [adaptive navigation](https://developer.android.com/develop/adaptive-apps/guides/build-adaptive-navigation), [list and detail](https://developer.android.com/develop/adaptive-apps/guides/list-detail) and [window size classes](https://developer.android.com/develop/ui/compose/layouts/adaptive/use-window-size-classes). The third pane is a custom example, never a universal rule.

- [2:06](https://www.youtube.com/watch?v=xPUZENis4gc&t=126s) compares phone bottom navigation with a wider rail layout.
- [5:55](https://www.youtube.com/watch?v=xPUZENis4gc&t=355s) compares pane arrangements in an email app.
- [12:48](https://www.youtube.com/watch?v=xPUZENis4gc&t=768s) to [13:11](https://www.youtube.com/watch?v=xPUZENis4gc&t=791s) shows a custom layout changing from red alone to red, green and blue panes.
- [15:28](https://www.youtube.com/watch?v=xPUZENis4gc&t=928s) to [15:30](https://www.youtube.com/watch?v=xPUZENis4gc&t=930s) shows the width growing from 434 to 910 while the height remains 220.
