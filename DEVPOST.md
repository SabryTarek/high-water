# Title
High Water

# Tagline
Spend $300,000 on flood protection, run the storm, and see if your streets stay dry.

# Inspiration
When heavy rain hits paved streets, water collects in the low spots. Cities can add rain gardens, permeable paving and storage tanks, but budgets are limited and where they go matters. I wanted to make that trade-off something you can see and try.

# What it does
High Water is a map of a small city district. You pick a storm, place flood measures within a $300,000 budget, and watch the water move and pool. The map prints the water depth on flooded squares. A table compares doing nothing, your plan, and the best plan found by a built-in search.

In a 35 mm, one-hour storm, the best plan found cuts the flooded area from 4,900 m² to 1,400 m², or 71%. In a 75 mm storm, the best plan found for the same budget cuts it by only 25%.

# How I built it
It is a web page in plain JavaScript, with no libraries. Water flows between 10-metre squares using a published simplification of the shallow-water equations. The search tries 150 plans, each time replacing a few measures, usually those that stored least for their cost.

The page has no server code, accounts, cookies or data collection. A Content Security Policy allows only the page's own scripts and styles.

# Challenges I ran into
My first version failed its own test: water on flat ground sloshed in a checkerboard pattern instead of settling. A published smoothing method fixed it.

My first map had one large hollow, so only total storage mattered. Five separate hollows made placement matter too.

# Accomplishments that I'm proud of
Every drop is accounted for: the tests check that all the rain ends up on the surface, in the soil, in the drains or in storage. The map also works by keyboard.

# What I learned
The same budget protects far less in a bigger storm, because the measures fill up.

# Limitations
The district, costs and soak rates are illustrative, not data from a real place. The search can miss better plans.

# What's next
Load real terrain and street maps, calibrate against a recorded flood, and model underground pipes.

# Built with
JavaScript, HTML, CSS, Canvas
