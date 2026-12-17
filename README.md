# Безодня Древніх

An unofficial Ukrainian Dota 2 fan quiz. Each run draws ten questions from a twenty-question bank. Correct answers add 25 metres, misses allow a retry without showing the solution, and skipped questions do not change depth.

## References and direction

- [I Tried The Minecraft Krillion](https://www.youtube.com/watch?v=kD3hoWCOg9E) (JettismToo) was the closest named reference found. Its listing and thumbnail were accessible; the underlying game and video playback could not be inspected. The answer-to-descent rule comes from the project brief.
- [Valve’s Dota 2 Reborn dashboard](https://www.dota2.com/reborn/part1) is the main menu reference. The upper navigation, restrained HUD, high-contrast action button and a separate hero showcase were adapted to fit a quiz rather than copied from the client.
- [Valve’s Gamescom trailer](https://www.youtube.com/watch?v=-cSFPIwMEq4) is linked from the cinema. The playable demonstration clips are the short ability previews from Valve’s [Axe](https://www.dota2.com/hero/axe), [Pudge](https://www.dota2.com/hero/pudge), and [Invoker](https://www.dota2.com/hero/invoker) pages. Valve’s [hero data](https://www.dota2.com/datafeed/herodata?language=english&hero_id=2) was used to verify ability and hero names.
- [Progressive disclosure](https://www.nngroup.com/articles/progressive-disclosure/) guided the decision to keep instructions, clips, and model inspection out of the main answering flow.

## Asset credits

- The Dota 2 wordmark, symbol, Axe hero animation, and demonstration footage are from Valve’s public Dota 2 site and CDN. The interactive mesh and textures are from Valve’s [Axe Workshop files](https://www.dota2.com/workshop/requirements/axe).
- The volcanic backdrop was generated for this project. The ambient track and synthesized cues are original; they are not Valve’s soundtrack. Inter and Oswald are self-hosted with their SIL Open Font License texts in `public/fonts`.
- This project is not affiliated with Valve. The public availability of an asset is not a license to redistribute it; review permissions before public distribution.

## Build and checks

- `pnpm build`
- `pnpm exec tsc --noEmit`
- `node --disable-warning=ExperimentalWarning --experimental-strip-types --test tests/quiz.test.ts`
