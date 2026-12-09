# Story

The format is described in `docs/game/story.md`. Text above the first entry is ignored.

## Intro
when: start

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

## Indices
id: marks
when: kirby-paris
draft: yes

[hydra 0(0)]
Your ally has learnt a new ability. It's eager to show you.

[hydra 0(0(0)0)]
[counter 64]
[ordinal]
First it takes a shape you remember: 4 necks, a counter of 64, and a battle that ended beyond Graham's number, $G = g_{64}$, a stack of 64 layers. Beneath it stands its ordinal.

When a hydra with ordinal $\alpha$ plays itself from counter $n$, it dies at the counter $H_\alpha(n)$, the Hardy hierarchy.

It cuts heads on the body first, each lowering $\alpha$ by 1 and raising $n$ by 1. Each other cut trades a limit $\lambda$ for the smaller $\lambda[n]$:
$$H_0(n) = n \qquad H_{\alpha+1}(n) = H_\alpha(n+1) \qquad H_\lambda(n) = H_{\lambda[n]}(n)$$

The battle you remember:
$$H_{\omega^{\omega+1}}(64) > G$$

Words can name more. Stack $G$ layers instead of 64, then as many layers as that result, and repeat:
$$g_{G} \;\to\; g_{g_{G}} \;\to\; g_{g_{g_{G}}} \;\to\; \cdots \qquad (G \text{ steps})$$

[hydra 0(0(0)000)]
2 more heads beside its side head leave all of that behind: $H_{\omega^{\omega+3}}(64)$ passes the whole chain, while the ordinal only rises to $\omega^{\omega+3}$.

Add heads, knots, and necks as you like. Every such hydra still dies, and its ordinal stays below some tower of $\omega$. Past every tower lies $\varepsilon_0$:
$$\omega,\;\; \omega^{\omega},\;\; \omega^{\omega^{\omega}},\;\; \ldots \;\longrightarrow\; \varepsilon_0$$

[tutorial]
[hydra 0(1)]
[counter 3]
Now it shows you the ability: 2 necks and 1 head, and that head carries an index of 1 head, a small head growing from it. Hydras without indices are plain.

Its ordinal writes the indexed head as $\Omega$. The whole hydra, $\psi(\Omega)$, is exactly $\varepsilon_0$, past every plain hydra.

[highlight 1 head]
Here is the rule of an indexed head. Suppose you cut it, in red. Its index goes with it.

[highlight 1 copy]
Look one step down to its knot. Remove the indexed head, and keep everything else on that knot: here, just the knot and its neck, lit in blue. A gap stays where the indexed head was.

[highlight 1 all]
Unlike a plain cut, the copies do not go one step lower. The blue part grows a new copy into the gap, ringed in gold with ×3. That copy has the same gap, and the next copy grows there.

3 new copies grow, as the counter shows, each in the previous one's gap. The blue part stays below and does not count. A plain head fills the last gap. Cut the indexed head.
[wait cut mark]

The indexed head is gone, and the hydra is plain: a single tall neck, 3 knots taller than before. The counter $n$ did not rise.

Its ordinal fell, as on every cut, to a tower of 4 $\omega$s, 1 more than the counter:
$$\psi(\Omega) \;\to\; \omega^{\omega^{\omega^{\omega}}}$$

A larger counter builds a taller tower. Every plain hydra lies below some tower, so for every $\alpha < \varepsilon_0$, $H_{\psi(\Omega)}(n)$ outgrows $H_\alpha(n)$ once $n$ is large enough.

[hydra 0(0(0)1)]
[counter 2]
[highlight 1 all]
Now the indexed head shares its knot with a tall neck. Everything on that knot but the indexed head is blue, the tall neck too. Cut the indexed head, at $n = 2$.
[wait cut mark]

The knot keeps its tall neck, and 2 new copies stand above it, each in the previous one's gap, each with its own tall neck. A plain head fills the last gap.

On a plain knot, a head with a 1-head index always follows that rule: drop it, keep everything else on its knot, and grow $n$ new copies of that, each in the previous one's gap, with a plain head in the last gap.

A plain cut copies sideways, onto the knot below, so a plain hydra never grows taller. An indexed head copies into its own place, so each copy stands on the one before, and the counter sets how many.

[tutorial off]
[tutorial]
[hydra 0(0(0)0)0(0(0)1)]
[counter 64]
[ordinal off]
The plain 4-necked hydra returns beside the indexed one, on the same body, the counter at 64. You know how its battle ends.

[fall]
The plain hydra is gone. The counter stands where its battle ended, drawn above: $H_{\omega^{\omega+1}}(64)$, 64 layers, beyond Graham's number.

[highlight 1 all]
Now cut the indexed head at that counter. Its blue part, the knot with its tall neck, grows that many new copies.
[wait cut mark]

The hydra nests more than Graham's number new copies, each in the previous one's gap, each with its own tall neck. They shrink into a spiral, far too many to draw.

Deep in the spiral, too small to see, the innermost copy has the 4-necked shape: a knot with a tall neck and 1 head. In each outer copy, that head's place holds all the copies inside it.

1 head in that place carried the first battle beyond Graham's number, and 2 more heads there passed the whole $g_G$ chain. Here, those places hold whole hydras, one inside the next, more than $G$ deep.

[tutorial off]
[counter off]
You recall a theorem of Kirby and Paris. First-order Peano Arithmetic proves, for each plain hydra on its own, that it dies. It cannot prove that every plain hydra dies.

[hydra 0(1)]
[ordinal]
A single indexed hydra already escapes it. Cut at counter $n$, the 2-necked indexed hydra becomes a plain tower of $n+1$ $\omega$s, which dies at $H_{\psi(\Omega)}(n)$. Peano Arithmetic cannot prove that every such tower dies. Yet every indexed hydra dies.

Powers, towers, arrows, $g_{g_G}$: every way of writing numbers you have met falls behind these hydras. From here on, only hydras measure hydras.

[tutorial]
[hydra 0(0(0)0)]
[counter 0]
[law 3]
[ordinal]
[count]
Unless you tame them. Fix the regrowth: every cut copies as if $n = 3$, whatever the counter shows. The counter starts at 0 and counts only the heads cut from the body.

Tamed, the 4-necked hydra dies at 81. Replace every $\omega$ in its ordinal with 3:
$$\omega^{\omega+1} \;\to\; 3^{3+1} = 81$$

Untamed, each head cut from the body raised $n$, and with it every later regrowth: the Hardy hierarchy. Tamed, regrowth stays at 3 and the counter only tallies: the slow-growing hierarchy, whose $G$ is not Graham's.
$$H_{\alpha+1}(n) = H_\alpha(n+1) \qquad G_{\alpha+1}(3) = G_\alpha(3) + 1$$

The same hydra, untamed and tamed:
$$H_{\omega^{\omega+1}}(64) > G \qquad G_{\omega^{\omega+1}}(3) = 81$$

[tutorial off]
It plays itself, tamed, to show you.
[wait]
[cut 124]

Then nothing is left. The hydra that once carried the counter beyond Graham's number stopped at 81.

[tutorial]
[hydra 0(1)]
[counter 0]
[highlight 1 all]
Tame the indexed hydra too. Its ordinal, $\psi(\Omega)$, has no $\omega$ to replace, so cut its indexed head first: it grows 3 new copies, each in the previous one's gap.
[wait cut mark]

The cut left the same tower of 4 $\omega$s as at $n = 3$. Replace each with 3:
$$\omega^{\omega^{\omega^{\omega}}} \;\to\; 3^{3^{3^{3}}} = 3^{7{,}625{,}597{,}484{,}987}$$

That number has 3,638,334,640,025 digits. Tamed, the indexed hydra still holds out far longer than the 4-necked one.

Yet its tower holds just 4 threes, nowhere near Graham's number. Even $3\uparrow\uparrow\uparrow 3$, short of $g_1$, is a tower of 7,625,597,484,987 threes.

[tutorial off]
[counter off]
[ordinal off]
Tamed hydras grow slowly. However, you have an inkling that eventually, even with this slow growing rule, the tamed hydra will reach Graham's number again.


## Bachmann–Howard
when: bho
draft: yes

[tutorial]
[hydra 0(0(0)2)]
[counter 2]
[ordinal]
An index can carry 2 heads; the hydra draws that head, index and neck, in rose. The ordinal writes that head $\Omega_2$, its index as the subscript, where the head with a 1-head index was $\Omega = \Omega_1$.

[ordinal off]
[highlight 1 all]
The blue part and the gold ring work as before: 2 new copies, each in the previous one's gap.

The rule has a last part, hidden until now. Each copy's lowest knot carries an index 1 head smaller than the cut one, and so does the head in the last gap. With 1 head, 1 smaller was none. Cut the indexed head.
[wait cut mark]

Each copy's lowest knot now carries a 1-head index, a small head beside the knot, and so does the head in the last gap.

[highlight 1 head]
Now take that last head, in red. Its index has 1 head, like the indices on the knots below it.

[highlight 1 copy]
Its blue part does not stop at its own knot. It reaches down past every knot whose index has at least as many heads, to the first with fewer: here, the plain knot on the body.

[highlight 1 all]
So nearly the whole hydra is blue, indexed knots included. It grows 2 new copies, each in the previous one's gap, ringed in gold. Cut the indexed head.
[wait cut mark]

Along the arch, the hydra now repeats 3 times: the old one and 2 copies, each in the previous one's gap, indexed knots and all. A plain head fills the last gap.

Once one of these indexed knots loses every branch but its index, it becomes an indexed head itself, and cutting it nests again, down to the first plain knot below it.

Every indexed head follows one rule: reach down to the first knot with a smaller index, or none. Copy everything on it but the cut head $n$ times, each in the previous one's gap. Each copy's lowest knot and the last head get an index 1 head smaller.

[tutorial off]
[counter off]
Proving that every hydra with indices of up to 2 heads dies needs more than the theory $\mathsf{ID}_2$, and each extra head on an index needs a stronger theory still.
