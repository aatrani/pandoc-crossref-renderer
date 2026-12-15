---
figureTitle: Figure
tableTitle: Table
eqnPrefix: [eq., eqns.]
figPrefix: [fig., figs.]
---

# Energy {#sec:energy}

Compare [@eq:kinetic] with [@eq:potential]. See [@fig:orbit] and [@tbl:parameters].

$$
E_k = \frac{1}{2}mv^2
$$
{#eq:kinetic}

$$ E_p = -GMm/r $$ {#eq:potential}

$$ E = E_k + E_p $$ {#eq:total}

## Model {#sec:model}

![Orbital evolution](orbit.svg){#fig:orbit}

| Parameter | Value |
|-----------|-------|
| Mass      | 1.0   |
| Radius    | 2.0   |

: Simulation parameters {#tbl:parameters}

# Results {#sec:results}

See [@sec:model], [@eq:total; @eq:potential; @eq:kinetic] and [@eq:kinetic; @eq:total].

Bibliography placeholder [@newton1687]. Intentional missing label [@fig:missing].

Inline code stays literal `[@eq:total]`.

~~~markdown
$$ x $$ {#eq:example}
[@eq:example]
~~~

To check duplicate warnings, temporarily copy the equation labelled `{#eq:total}` above.
