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

[tutorial]
Now its heads rest on its body. It nudges one toward you.
[wait cut]

A head directly on the body has nothing below it to copy. It stays gone, and the counter $n$ rises by 1.

[hydra 0(00)]
[counter 3]
[highlight 2 head]
Here is the exact regrowth rule. Suppose you cut a head above the body, marked in red.

[highlight 2 copy]
Look one step down to its knot. Remove the cut head, and keep everything else still attached to that knot: the branch lit in blue.

[highlight 2 all]
Look one step further down to the knot below that: here, the body, marked in gold with ×3. The blue branch becomes $n$ copies in total there, counting the blue branch itself as the first copy. Try cutting either head.
[wait cut]

Now 3 copies stand on the body: the blue branch that stayed, plus 2 new copies beside it. The counter $n$ did not rise.

[hydra 0(0(00))]
[counter 3]
[highlight 2 all]
Now look higher up, still with $n = 3$. Two steps below the cut head is the lower knot, not the body, so the gold anchor sits there instead.
[wait cut]

All 3 copies now sit on that lower knot: the remaining branch plus 2 new copies. Everything below the anchor stayed untouched.

[hydra 0(0(0(0)0)0)]
[counter 3]
[highlight 2 all]
Even on a branched hydra, the rule never changes. Cut this head, and everything still on its knot, whole sub-branches included, becomes $n$ copies in total on the knot below it, leaving outside branches alone.

Hover over the other heads to see what each cut would copy, then cut any head you like.
[wait cut]

Every cut follows that one rule: drop the head, and turn what remains on its knot into $n$ copies in total, with the staying branch as the first copy, attached one step lower.

[hydra 0(00)]
[counter 3]
[ordinal]
[count]
Its counter starts again at 3. Beneath it stand its ordinal, $\omega^2$, and the counter at which it dies. You recall that any ordinal decreases only finitely many times before reaching 0.

[tutorial off]
It plays the game against itself to show you. It grows wide, yet the ordinal shrinks.
[wait]
[cut 30]

Then nothing is left. It is dead now, and it will always die.

[tutorial]
[hydra 0(000)]
[counter 2]
It returns with 1 more head on the same knot and plays again, from a counter of just 2.
[wait]
[cut 40]

This game ends too, but only when the counter reaches 2,048, all from 1 extra head.

[tutorial off]
[hydra 0(0(0)0)]
[counter 64]
[count off]
It shows you a shape with just 4 necks: a knot carrying one tall neck and one side head, at $n = 64$.

Now it will play against itself once more, in the stance in which it fights.
[wait]
[battle]
[tutorial]
[wait battle beat 1]
One cut on the side head, and 64 copies of the tall neck line up on the body, as many as the counter shows.

[wait battle beat 2]
The first tall neck opens: cutting its top head packs 64 copies of the stub onto its knot, turning it into a neck with 64 heads.

[wait battle beat 4]
Cutting one of those 64 heads makes 64 necks of 63 heads; cutting one of those makes 64 necks of 62. Next, that cascade runs all the way down to 3, 2, 1, and bare heads.

[wait battle beat 8]
Now 64 rows from that first tall neck stand fanned out in order, from 63 heads down to 64 bare heads on the right. The counter is still 64, because only bare heads on the body raise it.

[wait battle counter 128]
Those 64 bare heads fall first, each adding 1:
$$64 + 64 = 128$$

[wait battle counter 1000]
The 63 remaining 1-head necks fall next. Each opens into $n$ bare heads and doubles the counter, doubling 128 sixty-three times:
$$128 = 2^{7} \to 2^{8} \to 2^{9} \to \cdots \to 2^{7+63} = 2^{70}$$

[wait battle tower]
The 2-head row falls too. Cutting one neck spawns $n$ 1-head necks, doubling the counter $n$ times ($n \to n \cdot 2^n > 2^n$). Repeated, the exponents stack into a tower:
$$2 \to 2^{2} \to 2^{2^{2}} = 2^{4} = 16 \to 2^{2^{2^{2}}} = 2^{16} = 65{,}536$$

Written in tens, that 2-head row builds a tower of 64 tens, too tall to see its top.

[wait battle chain]
The 3-head row falls next. Each neck spawns $n$ 2-head necks, building a new tower as tall as the counter:
$$n \;\to\; \underbrace{10^{10^{\cdot^{\cdot^{10}}}}}_{n \text{ tens}}$$
Each tower gives the height of the tower to its left.

[wait battle arrows]
The 4-head row falls, and towers no longer fit, so you write arrows. One arrow gives a power, two a tower:
$$10\uparrow 3 = 10^{3} \qquad 10\uparrow\uparrow 3 = 10\uparrow(10\uparrow 10) = 10^{10^{10}}$$

With 3 arrows, towers chain, as you just saw. Each new arrow repeats the one before, so the 4-head row brings the counter to 4 arrows:
$$10\uparrow\uparrow\uparrow 3 = 10\uparrow\uparrow(10\uparrow\uparrow 10)$$

[wait battle arrows 5]
Each row further left carries 1 more head per knot, so clearing it adds 1 more arrow, and each arrow dwarfs everything before it.

[wait battle arrows 30]
You remember Graham's number $G$, once the largest number used in a serious proof. With $\uparrow^{m}$ for $m$ arrows:
$$g_1 = 3\uparrow\uparrow\uparrow\uparrow 3 \quad g_2 = 3\uparrow^{g_1} 3 \quad g_3 = 3\uparrow^{g_2} 3 \quad \ldots \quad G = g_{64}$$

The counter passed $g_1$ back at 4 arrows. $G$ is still far ahead.

[wait battle arrows 63]
All 64 rows from the first tall neck are gone, 63 arrows in all. Now the second of the 64 tall necks steps forward.

[wait battle beat 75]
Cutting its top head packs as many heads onto its knot as the 63-arrow counter, ready to fan out into that many rows, far too many to draw.

[wait battle layers 2]
Each of those rows adds another arrow, stacking a second layer on top, as in $g_2 = 3\uparrow^{g_1} 3$: the layer below counts the arrows above. Each remaining tall neck adds 1 full layer.

[wait battle]
The hydra's last head is gone. Its stack holds 64 layers, like $G = g_{64}$, built on tens instead of threes, and its bottom layer dwarfs $g_1$.

[tutorial off]
The counter stands beyond Graham's number.

[hydra 0(0)]
[ordinal off]
[counter off]
It is friendly. You are unsure whether you will meet others.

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

[tutorial]
[hydra 0(0(0)0)0(0(0)1)]
[counter 64]
Set the 4-necked hydra beside a marked one, the counter at 64. Cut the 4 necks first.
[wait fall]

The 4 necks are gone, with every head they grew along the way. The counter stands where the first battle ended: beyond Graham's number.

Now cut the mark, at that counter.
[wait cut mark]

[tutorial off]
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
