# Minor Delays

Something is eating the subway. The official word is "Minor Delays".

A pixel-art roguelite played on real Boston trains. The departure board shows trains that are running right now. Pick one, fight your way down the line, and get off to bring a dark station's lights back on.

**[Play it](https://delays.standclear.org/)** in a browser, on a phone held sideways, a tablet or a computer. It isn't finished. You can ride the whole Blue Line, and [the plan](docs/PLAN.md#where-it-is-now) says what's in and what's next.

When a trip ends, the game sends a report of how it went, to help balance it: weapon, powers, stops and what did the damage. It doesn't say who played or on what, and there's a switch on the pause screen to turn it off.

## Run it yourself

It needs Node 22.18 or newer.

```
npm ci
npm run dev
```

The front page is at `/` and the game is at `/play/`. A copy you run yourself doesn't send trip reports anywhere. [CLAUDE.md](CLAUDE.md) says where everything is, and has the other commands.

## Read more

- [The plan](docs/PLAN.md)
- [Decisions so far](docs/DECISIONS.md)
- [How the game's words are written](docs/COPY.md)

## Credits

- Train data from the MBTA V3 API, under the MassDOT Developers License Agreement. This project isn't associated with or endorsed by the MBTA.
- Station facts from the stations' Wikipedia articles, by way of [Stand Clear](https://github.com/jackhale98/boston-express).
- [Pixelify Sans](https://github.com/eifetx/Pixelify-Sans) and [Barlow](https://github.com/jpt/barlow), under the SIL Open Font License. The licenses are in `public/licenses/`.
