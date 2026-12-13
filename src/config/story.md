# Story

The format is described in `docs/game/story.md`. Text above the first entry is ignored.

## Intro
when: start

### Arrival
You are a mathematician stuck in the realm of the Church–Kleene ordinal.
You have heard its name before, yet you hardly recall its meaning.

There is absolute nothingness at first.

[hydra 0(0)]
A tiny creature greets you! It is a hydra.

[counter 3]
It wants to show you what it can do.
[wait cut]

It regrows entire copies, as many as its counter $n$ shows, according to a simple, computable rule.

### Heads on the body
[tutorial]
Now 3 heads sit directly on its body. Try cutting one of them.
[wait cut]

A head on the body has nothing below it to copy. It does not grow back, and the counter $n$ goes up by 1.

### The regrowth rule
[hydra 0(00)]
[counter 3]
[highlight 2 head]
Now let's look at the exact regrowth rule. Suppose you cut the head marked in red.

[highlight 2 copy]
First, go one step down to its parent knot. Take away the cut head. That knot, with everything still on it, is marked in blue.

[highlight 2 all]
Next, go one more step down, to the gold knot. Here, that happens to be the body. The counter is 3, so the body gets 3 blue parts, the original and 2 copies. Try cutting either head.
[wait cut]

Now 3 copies stand on the body. The counter did not go up, because the cut head was not on the body.

### Anchor below
[hydra 0(0(00))]
[counter 3]
[highlight 2 all]
This hydra is one knot taller, and the counter is still 3. This time, 2 steps down from the cut head is a knot, marked in gold. The copies go there now instead of the body directly.
[wait cut]

Now 3 copies stand on that knot. Everything below it stayed the same.

### A branched hydra
[hydra 0(0(0(0)0)0)]
[counter 3]
[highlight 2 all]
The rule is identical on a branched hydra. Cut this head, and its parent knot is copied with everything still on it with whole branches included. The copies go onto the gold knot. Other branches stay as they are.

Hover over the other heads to see what each cut would copy. Then cut any head you like.
[wait cut]

Let's summarize the rule. First, take away the cut head. Then, copy its parent knot with everything still on it. Lastly, put the copies one step further down, so that there are $n$ in total.

### It plays itself
[hydra 0(00)]
[counter 3]
[ordinal]
[count]
The counter starts at 3 again. Below the hydra, you now see its ordinal, $\omega^2$, and the counter at which it dies. You do know that an ordinal can only decrease finitely many times before it reaches 0.

[tutorial off]
Watch it play against itself! It keeps getting wider, but its ordinal keeps getting smaller.
[wait]
[cut 30]

Nothing is left. Whichever cutting procedure you choose, the hydra always dies in the end.

### One more head
[tutorial]
[hydra 0(000)]
[counter 2]
It comes back with 1 more head on the same knot, and plays again. This time, the counter starts at only 2.
[wait]
[cut 40]

It dies again, but only once the counter reaches 2,048. The hydra before, with just 1 head fewer and a counter of 3, died at 24.

### Graham battle
[tutorial off]
[hydra 0(0(0)0)]
[counter 64]
[count off]
It now takes a new shape with just 4 necks. A knot carries a tall neck and a side head. The counter is 64.

It will play against itself once more, this time in its fighting pose.
[wait]
[battle]
[tutorial]
[wait battle beat 1]
First, it cuts the side head. The counter is 64, so 64 copies of the tall neck now stand on the body.

[wait battle beat 2]
Next, it cuts the top head of the first tall neck. The bare knot left behind is now a head, and 64 of those sit one step lower. The tall neck has become a neck with 64 heads.

[wait battle beat 4]
Cutting one of those heads leaves 63, and the neck becomes 64 necks with 63 heads. Cutting one of those gives 64 necks with 62 heads. This goes on down to 1 head, and then to bare heads.

[wait battle beat 8]
Now 64 rows from the first tall neck stand in order, from necks with 63 heads on the left to 64 bare heads on the right. The counter is still 64, since only heads cut on the body raise it.

[wait battle counter 128]
The 64 bare heads go first. Each one adds 1 to the counter:
$$64 + 64 = 128$$

[wait battle counter 1000]
Next come the 63 necks with 1 head. Each one turns into $n$ bare heads, and cutting those doubles the counter. So 128 doubles 63 times:
$$128 = 2^{7} \to 2^{8} \to 2^{9} \to \cdots \to 2^{7+63} = 2^{70}$$

[wait battle tower]
Then the necks with 2 heads fall. Each one turns into $n$ necks with 1 head, which double the counter $n$ times, to more than $2^n$. Over and over, the powers of 2 stack into a tower:
$$2 \to 2^{2} \to 2^{2^{2}} = 2^{4} = 16 \to 2^{2^{2^{2}}} = 2^{16} = 65{,}536$$

Written with tens, this row builds a tower of 64 tens. Its top is too high to see.

[wait battle chain]
Next, the necks with 3 heads fall. Each one turns into $n$ necks with 2 heads, which build a tower as tall as the counter:
$$n \;\to\; \underbrace{10^{10^{\cdot^{\cdot^{10}}}}}_{n \text{ tens}}$$
Each tower gives the height of the tower to its left.

[wait battle arrows]
Then the necks with 4 heads fall. Towers no longer fit, so you switch to arrows. Here, 1 arrow means a power, and 2 arrows mean a tower:
$$10\uparrow 3 = 10^{3} \qquad 10\uparrow\uparrow 3 = 10\uparrow(10\uparrow 10) = 10^{10^{10}}$$

With 3 arrows, you get a chain of towers, like the one you just saw:
$$10\uparrow\uparrow\uparrow 3 = 10\uparrow\uparrow(10\uparrow\uparrow 10)$$
Each new arrow repeats the one before it. So the necks with 4 heads bring the counter to 4 arrows.

[wait battle arrows 5]
Each row further left has 1 more head on each neck, and clearing it adds 1 more arrow. Each extra arrow makes the counter much, much bigger than before.

[wait battle arrows 30]
You remember Graham's number $G$. It was once the largest number used in a serious proof. Write $\uparrow^{m}$ for $m$ arrows:
$$g_1 = 3\uparrow\uparrow\uparrow\uparrow 3 \quad g_2 = 3\uparrow^{g_1} 3 \quad g_3 = 3\uparrow^{g_2} 3 \quad \ldots \quad G = g_{64}$$

The counter already passed $g_1$ at 4 arrows, but $G$ is still far ahead.

[wait battle arrows 63]
All 64 rows from the first tall neck are gone, and the counter has 63 arrows. Now the hydra starts on the second of the 64 tall necks.

[wait battle beat 75]
Cutting its top head puts as many heads on its knot as the counter, a number with 63 arrows. Cut any of those heads on that neck, and those wide necks will spread out into that many rows.

[wait battle layers 2]
Each of those rows adds 1 more arrow. This stacks a second layer on top, like in $g_2 = 3\uparrow^{g_1} 3$. The layer below counts the arrows in the layer above. Each remaining tall neck adds 1 more layer.

[wait battle]
The hydra's last head is gone. The counter now has 64 layers, just like $G = g_{64}$. It is built on tens instead of threes, and its bottom layer alone is far bigger than $g_1$.

### Beyond Graham
[tutorial off]
The counter is now beyond Graham's number.

[hydra 0(0)]
[ordinal off]
[counter off]
It is friendly. You are unsure whether you will meet others.

## Indices
id: marks
when: kirby-paris

### A new ability
settled: yes
[hydra 0(1)]
Your friend has learnt a new ability! It's eager to show you.

However, before you're ready to understand it, you must learn about the Hardy hierarchy.

### Hardy hierarchy
settled: yes
[hydra 0(0(0)0)]
[counter 64]
[ordinal]
Your friend morphs into a familiar shape. You recall that this shape easily pushed the counter beyond Graham's number $G = g_{64}$.

For that reason, it will serve as a good introduction for the upcoming Hardy hierarchy notation $H_\alpha(n)$.

You actually already know the Hardy hierarchy! It is exactly the counter at which the hydra dies under the standard regrowth rules.

A hydra with the ordinal $\alpha$ dies at $H_\alpha(n)$. Heads on the body are cut first, with each cut lowering $\alpha$ by 1 and raising $n$ by 1. Otherwise, cutting the rightmost head trades a limit $\lambda$ for the smaller $\lambda[n]$:
$$H_0(n) = n \qquad H_{\alpha+1}(n) = H_\alpha(n+1) \qquad H_\lambda(n) = H_{\lambda[n]}(n)$$

[hydra 0(0)0]
[counter 3]
For instance, take a neck and a head on the body, $\omega+1$, with the counter at 3. Watch the ordinal and the counter.
[wait]
[cut 6]

$H_{\omega+1}(3) = H_{\omega}(4) = H_4(4) = H_0(8) = 8$. You always replace the limit ordinal with the $n$-th element of the sequence leading up to it.

[hydra 0(0(0)0)]
[counter 64]
Here, $H_{\omega^{\omega+1}}(64) > G$. You might wonder how the hydra fares against simple tricks, like stacking $G$ layers instead of 64, then as many layers as that result, and then repeating:
$$g_{G} \;\to\; g_{g_{G}} \;\to\; g_{g_{g_{G}}} \;\to\; \cdots \qquad (G \text{ steps})$$

### Below epsilon zero
settled: yes
[hydra 0(0(0)000)]
Mere 2 additional heads raise the ordinal only to $\omega^{\omega+3}$, yet $H_{\omega^{\omega+3}}(64)$ passes that entire chain.

No matter how tall and wide the hydra is, it will die in a finite number of cuts. Its ordinal always lies below some tower of $\omega$s, and every tower lies below $\varepsilon_0$:
$$\omega,\;\; \omega^{\omega},\;\; \omega^{\omega^{\omega}},\;\; \ldots \;\longrightarrow\; \varepsilon_0$$

### First index
settled: yes
[tutorial]
[hydra 0(1)]
[counter 3]
Now you are ready to see the ability.

You notice that the hydra head has a small hydra head growing out of it. The ordinal corresponding to the head with that tiny head is $\Omega$, and the whole hydra becomes $\psi(\Omega) = \varepsilon_0$.

You do not need to understand yet why we use the symbols $\Omega$ and $\psi$. However, they will become important later on.

[highlight 1 head]
Suppose you cut the larger head with a head growing out of it. Let's call the smaller head the larger head's hat. The number of heads in a hat is called its index.

[highlight 1 hat]
The cut would remove the large head's hat.

[highlight 1 knot]
Next, go one step downwards from that larger head to its parent knot.

[highlight 1 all]
Lastly, copy everything above that knot. Here, that is just the large head. Put the copy on top of the large head, where the hat was.
[wait cut mark 1]

But this is not the end, since the counter equals 3. We still have 2 more repetitions to do. Look once again at the spot where the hat would have been, now on the newest copy of the head, and repeat the process. And then once again.
[wait grow]
[wait grow]

The hydra has lost its hat. Now it is a single tall neck, 3 knots taller than before! The counter stayed at 3, and its ordinal fell, as it does on every cut. The corresponding ordinal is now a tower of 4 $\omega$s:
$$\psi(\Omega) \;\to\; \omega^{\omega^{\omega^{\omega}}}$$

[tutorial off]
[hydra 0(1)]
If the counter were $n$, the resulting tower would have $n+1$ $\omega$s. Every hydra without a hat lies below some tower. Hence, for every $\alpha < \varepsilon_0$, $H_{\psi(\Omega)}(n)$ outgrows $H_\alpha(n)$ once $n$ is large enough.

### Index beside a neck
settled: yes
[tutorial]
[hydra 0(0(0)1)]
[counter 2]
[highlight 1 head]
This time, the head with a hat shares its knot with a tall neck.

[highlight 1 knot]
As before, you remove the hat, and you go one step down to the knot below.

[highlight 1 copy]
Now there is more above that knot. We copy all of it, both the tall neck and the head.

[highlight 1 all]
Put that copy on top of the head, directly where the hat was removed. The counter is 2, so do it 2 times.
[wait cut mark 1]
[wait grow]

Each copy brought its own tall neck along, and the copies stand one on top of another.

A cut on a hydra without a hat copies parts sideways onto the knot below, so such a hydra never grows taller. A head with a hat stacks its copies upward instead. We will soon see that this quickly results in incomprehensible shapes!

### Indexed knot
settled: yes
[hydra 0(1(1))]
[counter 2]
[highlight 1 head]
Nothing stops knots from wearing hats as well! Here, the head with a hat stands on a knot that also has a hat. The knot's hat is the small head beside it.

[highlight 1 knot]
The hat on a knot changes how far down you need to go. Go down past every knot with a hat, until you reach a knot without one. Here, that happens to be the first knot above the body.

[highlight 1 copy]
Copy everything above that knot. This time, the copy also holds the knot with the hat.

[highlight 1 all]
The head's hat comes off first, so its copy has no hat. Append the copy on top of the large head. The counter is 2, so do it 2 times.
[wait cut mark 1]
[wait grow]

Knots with and without hats now take turns up one tall neck. At the very top sits a head without a hat.

Once a knot with a hat loses all its branches, it becomes a head with a hat.

Let's summarize the procedure. First, remove the hat. Then, go down to the first knot without a hat. Copy everything above that knot, and append the copy on top of the head, exactly where the hat was. Do this $n$ times, each time putting the same copy on top of the newest copy of the head.

### Endless nest
settled: yes
[tutorial off]
[hydra 0(0(0)0)0(0(0)1)]
[counter 64]
[ordinal off]
Let's see how quickly this can spiral! On the right side is the familiar shape that beat Graham's number. On the other side is a head with a hat, next to a tall neck. The counter is 64.

[fall]
You know how the Graham battle ends. When it dies, the counter grows beyond Graham's number. The counter is now $H_{\omega^{\omega+1}}(64)$.

[highlight 1 all]
Now cut the head with the hat. The counter is enormous, so what do you expect to happen next?
[wait cut mark]

The hat vanished, and the copies piled up with each copy bringing its own tall neck. They curl into a spiral that ends extremely far away.

Naturally, you can only see the first few turns. The spiral holds as many copies as the counter says, and that is beyond Graham's number.

Gaze into the spiral and try to feel the vast depth. The innermost copy has the same shape as the Graham battle hydra, which alone pushed the counter beyond Graham's number. Just imagine how many cuts it would take to even start seeing heads directly connected to the body!

### Peano Arithmetic
settled: yes
[counter off]
You recall the Kirby–Paris theorem. First-order Peano Arithmetic can prove that any single hydra without a hat dies. However, it cannot prove that every hydra without a hat dies.

Looking at this hydra, you do have an intuitive feeling for why that might be the case.

[hydra 0(1)]
[ordinal]
One head with a hat is already too much for Peano Arithmetic. Cut it with counter $n$, and it turns into a tower of $n+1$ $\omega$s, which dies at $H_{\psi(\Omega)}(n)$. Peano Arithmetic cannot prove that this happens for every $n$. Still, every hydra with hats dies too.

### Tamed hydra
settled: yes
[tutorial]
[hydra 0(0(0)0)]
[counter 0]
[law 3]
[ordinal]
[count]
Nonetheless, hydras can also be tamed. A tamed hydra always copies as if $n = c$, where $c$ is a fixed nonzero natural number, no matter what the counter shows. Here, $c = 3$. The counter starts at 0, and it only goes up when you cut a head off the body.

With the tamed rule, the Graham shape hydra dies with the counter at mere 81. You get that number by replacing each $\omega$ in its ordinal with 3:
$$\omega^{\omega+1} \;\to\; 3^{3+1} = 81$$

[tutorial off]
Without taming, every head cut off the body raises $n$, and thus every later cut produces more copies. That results in the Hardy hierarchy. With taming, the copies stay at 3, and the counter only counts. That is the slow-growing hierarchy. Its letter is also $G$, but it has nothing to do with Graham's number.

$$H_{\alpha+1}(n) = H_\alpha(n+1) \qquad G_{\alpha+1}(3) = G_\alpha(3) + 1$$
$$H_{\omega^{\omega+1}}(64) > G \qquad G_{\omega^{\omega+1}}(3) = 81$$

Watch the tamed version play against itself!
[wait]
[cut 124 grown]

The same shape that once pushed the counter beyond Graham's number now stops at 81.

### Tamed index
settled: yes
[tutorial]
[hydra 0(1)]
[counter 0]
[highlight 1 all]
Let's try taming the hydra with the hat too! Its ordinal $\psi(\Omega)$ has no $\omega$ to replace. So first cut the head with the hat. It makes 3 copies.
[wait cut mark 1]
[wait grow]
[wait grow]

The result is the same tower of 4 $\omega$s as with counter 3 before. Now replace each $\omega$ with 3:
$$\omega^{\omega^{\omega^{\omega}}} \;\to\; 3^{3^{3^{3}}} = 3^{7{,}625{,}597{,}484{,}987}$$
That number has 3,638,334,640,025 digits. The tamed Graham hydra stopped at 81.

[tutorial off]
Still, this tower holds only 4 threes. It is nowhere near Graham's number. Even $3\uparrow\uparrow\uparrow 3$, which is smaller than $g_1$, is already a tower of 7,625,597,484,987 threes.

### Coda
settled: yes
[counter off]
[ordinal off]
Tamed hydras grow exceedingly slowly. It is called the slow-growing hierarchy for a good reason! However, you have an inkling that eventually, even with this agonizingly slow rule, the tamed hydra will reach Graham's number again.

## Bachmann–Howard
id: bachmann-howard
when: bho

### Two-head index
settled: yes
[tutorial]
[hydra 0(0(0)2)]
[counter 2]
[ordinal]
[highlight 1 hat]
It seems that hats can grow bigger too! This head wears a hat with 2 heads. Pink marks a 2-head hat.

The ordinal writes a head with a 2-head hat as $\Omega_2$. The index, the number of heads in the hat, becomes the small number below the $\Omega$. A 1-head hat was $\Omega$, which you can also write as $\Omega_1$.

[ordinal off]
[highlight 1 knot]
Cutting it starts as before. Go one step down, to the knot below.

[highlight 1 copy]
Copy everything above that knot. Here, that is the tall neck and the head.

[highlight 1 all]
Now comes the new part. The hat does not come off. It only loses 1 head, and the copies carry that smaller hat as well. The counter is 2, so append the copy 2 times.
[wait cut mark 1]
[wait grow]

The head you cut and every copy of it now wear a 1-head hat.

With a 1-head hat, losing 1 head leaves no hat at all. That is why the hydra couldn't show you this before.

### Reach down
settled: yes
[highlight 1 head]
Now look at the top head. Its hat has 1 head, just like the hats on the knots below it.

[highlight 1 knot]
So you go down past every knot with a hat, as before. Here, that takes you all the way to the first knot above the body.

[highlight 1 copy]
That means you copy almost the whole hydra, hats included.

[highlight 1 all]
This hat has only 1 head, so it comes off completely. Append the copy on top of the head 2 times.
[wait cut mark 1]
[wait grow]

Follow the arch from the body to the top head. The same pattern repeats 3 times along it, hats and all. At the very top sits a head without a hat.

### Compare hats
settled: yes
[hydra 0(1(2(2)))]
[counter 2]
[highlight 1 head]
Here is a new hydra. The top head wears a 2-head hat. The knot below it also wears a 2-head hat, and the knot below that wears a 1-head hat.

[highlight 1 knot]
On the way down, compare each knot's hat with the hat of the head you cut. If the knot's hat is just as big or bigger, go past it. Stop at the first knot whose hat is smaller.

Here, the first knot's hat has 2 heads, as many as yours, so you go past it. The next knot's hat has only 1 head, so you stop there.

[highlight 1 copy]
Copy everything above that knot.

[highlight 1 all]
The hat loses 1 head, and you append the copy on top of the head 2 times.
[wait cut mark 1]
[wait grow]

Hats with 2 heads and hats with 1 head now take turns up the neck.

A knot without a hat counts as a hat with 0 heads, so it is always smaller. That is why a 1-head hat always took you down to the first knot without a hat.

Let's update the summary. First, remove 1 head from the hat. Then, go down to the first knot whose hat is smaller than the hat you started with. Copy everything above that knot, and append the copy on top of the head. Do this $n$ times, each time putting the same copy on top of the newest copy of the head.

### Beyond ID2
settled: yes
[tutorial off]
[counter off]
[hydra 0(2)]
[ordinal]
A single head with a 2-head hat stands for the Bachmann–Howard ordinal $\psi(\Omega_2)$. It plays the same role as $\psi(\Omega)$. It diagonalizes over all possible hydras with at most 1-head hats.

Every hydra without a hat lies below one head with a 1-head hat, and Peano Arithmetic cannot prove that they all die. Every hydra with only 1-head hats lies below this hydra, and a much stronger theory, $\mathsf{ID}_1$, cannot prove that they all die.

Proving that every hydra with hats of up to 2 heads dies needs more than the theory $\mathsf{ID}_2$. Each extra head on a hat needs a stronger theory still.

Something surprising happens at this point. Even tamed, following the slow-growing hierarchy $G$, this hydra's final counter grows faster as $c$ increases than that of any untamed hydra without a hat.

You recall that even simple untamed hydras without hats vastly surpassed Graham's number. And this one, even tamed, far surpasses all of them.

### Tamed two-head hat
settled: yes
[tutorial]
[law 3]
[highlight 1 all]
But you wonder how it is possible that even when tamed it grows so fast. Here, we set $c = 3$. Let's see what happens.
[wait cut mark]

The hat lost 1 head and 3 copies stacked on top. Now we have 4 hats with 1 head each.

Each cut removes at most 1 head from a hat, and the number of hats themselves can grow. However, every time, the corresponding ordinal type of the hydra strictly decreases.

### Hats keep returning
settled: yes
[tutorial off]
[ordinal off]
Let's see where this process would lead.
[wait]
[cut 6 grown]

Every cut removed at most 1 hat, yet the hats went from 4 to 61. And this would continue still, for a very, very long time.

A cut on a head with a hat copies everything above the first knot with a smaller hat, and the copies bring their own hats, so the number of hats can grow. Taming might fix how many copies grow, but not how large they get.

The taming rule is effectively powerless here. And there is no easy way to tame it further, unless you set the regrowth constant to 1 or 0 directly.

After 100 cuts, this hydra would be 328 levels high, with 41,447 hats, and the hats would still be multiplying. It does lose all of its hats eventually, though. At the end, the hydra would be astonishingly tall.

### Same growth
settled: yes
[hydra 0(2)]
[ordinal]
In fact, the growth rate of this hydra with the tamed regrowth constant is the same as the growth rate of the untamed hydra whose hat has just 1 head instead of 2!

This makes you wonder whether there exists a hydra with a corresponding ordinal so vast, so unimaginably immense, that the slow-growing hierarchy $G$ would grow at the same speed as the Hardy hierarchy $H$ at the same ordinal.

Just how far can that be?

How much more can the hydra grow? Is there even a conceptual ceiling?

You recall that the hydra follows a computable rule...
