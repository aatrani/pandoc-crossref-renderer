---
eqnPrefix: [eq., eqns.]
figureTitle: Figure
tableTitle: Table
---

**Obsidian cross-reference check**

Open this note in Reading view, then Live Preview with the cursor here. Use default plugin settings. Keep `orbit.svg` beside this note for the image check. Everything else works without the image.

**Forward references**  
The total energy is given by [@eq:total]. The orbit appears in [@fig:orbit]. Input values are in [@tbl:inputs]. See [@sec:balance] for the derivation.

Expected in order — `eq. 3`, `fig. 1`, `tbl. 1`, `sec. 1.1`. Click each number to check its destination.

# Orbital energy {#sec:energy}

For a body of mass $m$ moving at speed $v$, the kinetic energy is

$$
K = \frac{1}{2}mv^2
$$
{#eq:kinetic}

The gravitational potential energy is

$$ U = -\frac{GMm}{r} $$ {#eq:potential}

## Energy balance {#sec:balance}

Adding both terms gives

$$
\begin{aligned}
E &= K + U \\
  &= \frac{1}{2}mv^2 - \frac{GMm}{r}.
\end{aligned}
$$
{#eq:total}

Check that the three numbers appear on the right as `(1)`, `(2)` and `(3)`, without covering the math. No raw labels should remain visible outside editing regions or code.

- Reversed pair — [@eq:total; @eq:kinetic] should read `eqns. 1, 3`.
- Unsorted range — [@eq:total; @eq:kinetic; @eq:potential] should read `eqns. 1-3`.

# Model inputs {#sec:inputs}

![Orbital evolution](orbit.svg){#fig:orbit}

Expected caption — `Figure 1: Orbital evolution`.

| Quantity | Value |
| -------- | ----: |
| Mass     |     1 |
| Radius   |     2 |

: Simulation inputs {#tbl:inputs}

Expected caption — `Table 1: Simulation inputs`. This heading should be numbered `2`.

**Warnings and exclusions**

Only [@eq:missing] should show an unresolved warning. The bibliography citation [@newton1687] and inline code `[@eq:kinetic]` should stay literal.

~~~markdown
$$ x = 0 $$ {#eq:ignored}
[@eq:ignored]
# Ignored heading {#sec:ignored}
~~~

**Live Preview editing checks**

1. Move the cursor into the first equation, then away. Its label should appear for editing and disappear again.
2. Insert the line below in a new paragraph above the first equation. The forward reference to total energy should change to `eq. 4`. Undo and check that it returns to `eq. 3`.

~~~markdown
$$ p = mv $$ {#eq:momentum}
~~~

3. Temporarily rename `eq:potential` to `eq:kinetic` in the second definition. Move away, check for duplicate warnings, then undo.
4. Type `@eq:` on a blank line. Choose `eq:total` and verify that Source mode shows `[@eq:total]`. Undo your edits.
5. Switch back to Reading view. Confirm that the original numbering is restored.

# Reference styles {-}

Compare [@Eq:total] with [-@eq:total]. Expect `Eq. 3` and `3`. Both should jump to total energy. The heading above and the following equation should have no number.

$$ E = K + U $$
