# Story

The format is described in `docs/game/story.md`. Text above the first entry is ignored.

## Intro
when: start
draft: yes

You are a mathematician stuck in the realm of the Church–Kleene ordinal.
You have heard its name before, yet you hardly recall its meaning.

There is absolute nothingness at first.

[hydra 0(0)]
A tiny creature greets you. It is a hydra.

[counter 3]
It wants to show you what it can do.
[wait cut]

It regrows entire copies, as many as its counter $n$ shows, according to a simple, computable rule.

Now its heads rest on its body. It nudges one toward you.
[wait cut]

That head stays gone, and the counter rises by 1.

[hydra 0(0(00))]
It stretches a longer neck, proud of it, and waits.
[wait cut]

This time whole branches return, each a copy of the branch you wounded.

[hydra 0(00)]
[counter 3]
[ordinal]
[count]
Its counter starts again at 3. Beneath it stand its ordinal, $\omega^2$, and the counter at which it dies. You recall that any ordinal decreases only finitely many times before reaching 0.

It plays the game against itself to show you. It grows wide, yet the ordinal shrinks.
[wait]
[cut 30]

Then nothing is left. It is dead now, and it will always die.

[hydra 0(000)]
[counter 2]
It returns with 1 more head on the same knot and plays again, from a counter of just 2.
[wait]
[cut 40]

This game ends too, but only when the counter reaches 2,048, all from 1 extra head.

[hydra 0(0(0)0)]
[counter 64]
[count off]
It shows you a shape with just 4 necks.

Now it will play against itself once more, in the stance in which it fights.
[wait]
[battle]

A single wound, and 64 simpler copies line up, as many as the counter shows. The first opens into a fan of rows, each simpler than the one before.
[wait battle counter 128]
A copy in the simplest row, on the right, fell into 64 bare heads. Each head adds 1:
$$64 + 64 = 128$$

[wait battle counter 1000]
The rest of that row falls at once. Each of its 64 copies doubles the counter:
$$64 = 2^{6} \to 2^{7} \to 2^{8} \to \cdots \to 2^{6+64} = 2^{70}$$

[wait battle tower]
The next row falls at once too. Each copy opens into $n$ copies of the row before, so the counter doubles $n$ times: $n \to n \cdot 2^n > 2^n$. Repeated, the exponents stack into a tower:
$$2 \to 2^{2} \to 2^{2^{2}} = 2^{4} = 16 \to 2^{2^{2^{2}}} = 2^{16} = 65{,}536$$

Written in tens, the counter is a tower of 64 tens, too tall to see its top.

[wait battle chain]
One row further, each copy builds a tower as tall as the counter:
$$n \;\to\; \underbrace{10^{10^{\cdot^{\cdot^{10}}}}}_{n \text{ tens}}$$
Each tower gives the height of the tower to its left.

[wait battle arrows]
Another row falls, and towers no longer fit, so you write arrows. With 1 arrow you get a power, with 2 a tower:
$$10\uparrow 3 = 10^{3} \qquad 10\uparrow\uparrow 3 = 10\uparrow(10\uparrow 10) = 10^{10^{10}}$$

With 3 arrows, towers chain, as you just saw. Each new arrow repeats the one before, and the counter has 4:
$$10\uparrow\uparrow\uparrow 3 = 10\uparrow\uparrow(10\uparrow\uparrow 10)$$

[wait battle arrows 5]
Every row that falls adds an arrow, and each arrow dwarfs everything the counter has been.

[wait battle arrows 30]
You remember Graham's number $G$, once the largest number used in a serious proof. With $\uparrow^{m}$ for $m$ arrows:
$$g_1 = 3\uparrow\uparrow\uparrow\uparrow 3 \quad g_2 = 3\uparrow^{g_1} 3 \quad g_3 = 3\uparrow^{g_2} 3 \quad \ldots \quad G = g_{64}$$

The counter passed $g_1$ long ago. $G$ is still far ahead.

[wait battle arrows 63]
The first of the 64 copies is spent. The second opens into about as many rows as the counter, far too many to draw.

[wait battle layers 2]
Each of those rows added an arrow, so a new layer sits on top, as in $g_2 = 3\uparrow^{g_1} 3$: the layer below says how many arrows it has. Each of the 64 copies adds 1 layer.

[wait battle]
The hydra's last head is gone. Its stack has 64 layers, like $G = g_{64}$, but built on tens instead of threes, and its bottom layer dwarfs $g_1$.

The counter stands beyond Graham's number.

[hydra 0(0)]
[ordinal off]
[counter off]
It is friendly. You will not meet many friendly beings here.

## Marks
when: kirby-paris
draft: yes

[hydra 0(0(0)0)]
[counter 64]
You remember this hydra: 4 necks, a counter of 64, and a battle that ended beyond Graham's number.

Words alone can go further. Build Graham's number again, with $G$ layers instead of 64. Take the result as the new number of layers, and repeat that $G$ times.

[hydra 0(0(0)000)]
A knot with 2 more heads leaves all of that behind.

[hydra 0(0(0)1)]
[counter 2]
Back to 4 necks. Its lone head now carries a mark, a small head growing from its own. The hydra offers it to you.
[wait cut mark]

Where the mark was, the hydra grows a copy of itself, and inside that copy another: as many copies as the counter shows, here 2. The innermost copy ends in a plain head.

[hydra 0(0(0)0)0(0(0)1)]
[counter 64]
Set the 4-necked hydra beside a marked one, the counter at 64. Cut the 4 necks first.
[wait fall]

The 4 necks are gone, with every head they grew along the way. The counter stands where the first battle ended: beyond Graham's number.

Now cut the mark, at that counter.
[wait cut mark]

The hydra nests more than Graham's number copies of itself, each holding the next where its lone head was.
[hold 6]

[zoom tip 3]
The fall toward the innermost copy does not end. In the first battle, copies stood side by side, one layer each. Here they nest: each copy does to the whole hydra inside it what the 4 necks did to a single head.
[hold 6]

[zoom 1 14]
A hydra without a mark never grows taller than you drew it; its copies only spread wider. A mark grows a hydra as tall as the counter, so in the end it outlasts every hydra drawn without one.
[hold 10]

[hydra 0(0(0)2)]
[counter off]
A mark can carry 2 heads. Cut, it grows copies that carry marks of their own, and cutting each of those nests the whole hydra again.

Arithmetic could not even prove that every plain hydra dies. Marked hydras escape far stronger proofs, and each extra head on a mark escapes stronger ones still. Yet every one of them dies.

[counter off]
Powers, towers, arrows: every way of writing numbers you have met falls behind. From here on, only hydras measure hydras.
