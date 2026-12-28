# High Water: a street flood planner

You have $300,000 to keep a small district's streets dry. Place rain gardens, permeable paving and storage tanks on the map, run a storm, and see where water still pools. Then compare your plan with one found by search.

**[Try it live](https://sabrytarek.github.io/high-water/)** · **[Watch the demo (80 seconds, captions, no sound)](https://sabrytarek.github.io/high-water/demo.mp4)**

![The planner showing a plan found by search](screenshot.png)

## Run it

```sh
git clone https://github.com/SabryTarek/high-water.git
cd high-water
node --test
```

Then open `index.html` in a browser. There is nothing to install, and only the tests need Node.

Want to help? Start with [CONTRIBUTING.md](CONTRIBUTING.md).

## Results

Flooded means the water reached 10 cm at some point. The plans cost at most $300,000 and are the best of 150 tried.

| Storm (one hour) | Flooded, no measures | Flooded, best plan found | Reduction |
|---|---|---|---|
| Heavy, 35 mm | 4,900 m² | 1,400 m² | 71% |
| Severe, 50 mm | 6,800 m² | 5,000 m² | 26% |
| Extreme, 75 mm | 11,400 m² | 8,500 m² | 25% |

The same budget does much less in bigger storms, because the measures fill up.

## How it works

- **Map:** 24 × 16 squares, each 10 × 10 m, with a gentle slope and five hollows. Buildings block flow, and their roof water runs to the open squares beside them.
- **Flow:** water moves between squares using the local-inertial form of the shallow-water equations [1], with a smoothing step that prevents false oscillations [2].
- **Losses:** yards soak up 8 mm/h and parks 20 mm/h. Street drains remove 12 mm/h.
- **Search:** starting from an empty plan, it repeatedly drops a few measures, favouring those that stored least for their cost. It refills the budget at random and keeps the change if flooding is no worse. It is a heuristic, so a better plan may exist.

| Measure | Cost per square | Holds | Fills at up to | Goes on |
|---|---|---|---|---|
| Rain garden | $12,000 | 25 m³ | 300 mm/h | yard, park |
| Permeable paving | $10,000 | 15 m³ | 300 mm/h | road |
| Storage tank | $50,000 | 80 m³ | 1,800 mm/h | any open ground |

## Checks

The tests confirm that:
- all rain is accounted for as surface water, soaked, drained or stored, to within one part in a million
- a level lake over uneven ground stays still, and a mound of water on flat ground settles level
- depths never go negative, and measures never hold more than their capacity
- the search is repeatable, stays within budget and reduces flooding

Separately, cutting the time step to a quarter or less changed the flooded area by at most one square (100 m²) in the plans I checked.

## Limits

The district, costs, soak rates and storms are illustrative. They are not calibrated to a real place, and this is not a design tool. No water crosses the district's edge, and underground pipes are reduced to one fixed drain rate.

## Security and privacy

The page is static: no server code, accounts, cookies, third-party scripts or data collection. A Content Security Policy allows only the page's own scripts and styles, and blocks network requests from scripts.

## References

1. Bates, Horritt and Fewtrell (2010), *Journal of Hydrology* 387. [doi:10.1016/j.jhydrol.2010.03.027](https://doi.org/10.1016/j.jhydrol.2010.03.027)
2. de Almeida, Bates, Freer and Souvignet (2012), *Water Resources Research* 48. [doi:10.1029/2011WR011570](https://doi.org/10.1029/2011WR011570)

## License

[MIT](LICENSE)
