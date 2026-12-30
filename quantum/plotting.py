from itertools import cycle

import numpy as np
import matplotlib.pyplot as plt
from matplotlib.colors import LinearSegmentedColormap

from .tomography import (to_density_matrix, number_of_qubits, reduced_density_matrix,
                         bloch_vector, pauli_covariance_matrix, tomography_errors)

# Functii de vizualizare: probabilitati, amplitudini, sfera Bloch si actiunea unei porti.

#REPREZENTAREA PROBABILITATILOR
def plot_state_probabilities(state):
    state = np.array(state, dtype=complex)
    probs = np.abs(state) ** 2
    n = int(np.log2(len(state)))
    plt.figure(figsize=(max(4, len(state) * 0.6), 3.5))
    plt.bar(np.arange(len(probs)), probs)
    plt.xticks(np.arange(len(probs)), [format(k, f"0{n}b") for k in range(len(probs))])
    plt.ylim(0, 1)
    plt.xlabel("Basis state")
    plt.ylabel("Probability")
    plt.title("Measurement probabilities")
    plt.tight_layout()
    plt.show()

#REPREZENTAREA SFEREI BLOCH
def _draw_bloch(ax, state, name = ""):
    x, y, z = bloch_vector(state)
    r = np.sqrt(x ** 2 + y ** 2 + z ** 2)

    u, v = np.mgrid[0:2 * np.pi:30j, 0:np.pi:15j]
    ax.plot_wireframe(np.cos(u) * np.sin(v), np.sin(u) * np.sin(v), np.cos(v),
                      color="lightgray", linewidth=0.5)

    for d in [(1, 0, 0), (0, 1, 0), (0, 0, 1)]:
        ax.plot([-d[0], d[0]], [-d[1], d[1]], [-d[2], d[2]], color="gray", linewidth=0.8)
    ax.text(0, 0, 1.15, "|0>");  ax.text(0, 0, -1.25, "|1>")
    ax.text(1.2, 0, 0, "|+>");   ax.text(-1.35, 0, 0, "|->")
    ax.text(0, 1.2, 0, "|+i>");  ax.text(0, -1.4, 0, "|-i>")

    if r > 1e-9:
        ax.quiver(0, 0, 0, x, y, z, color="red", linewidth=2, arrow_length_ratio=0.1)
        theta = np.arccos(np.clip(z / r, -1, 1))
        phi = np.arctan2(y, x) if np.hypot(x, y) > 1e-9 else 0.0
        info = f"θ = {theta:.2f}, φ = {phi:.2f}, |r| = {r:.2f}"
    else:
        ax.scatter([0], [0], [0], color="red", s=40)
        info = "|r| = 0.00 (maximally mixed)"

    ax.set_box_aspect((1, 1, 1))
    ax.set_axis_off()
    ax.set_title(f"{name}\n{info}" if name else info, fontsize=10)

def plot_bloch_representation(state):
    fig = plt.figure(figsize=(5, 5))
    _draw_bloch(fig.add_subplot(projection="3d"), state)
    plt.show()

def plot_reduced_bloch(state, qubits = None):
    if qubits is None:
        qubits = range(number_of_qubits(to_density_matrix(state)))
    qubits = np.atleast_1d(qubits)

    fig = plt.figure(figsize=(4 * len(qubits), 4.5))
    for k, q in enumerate(qubits):
        ax = fig.add_subplot(1, len(qubits), k + 1, projection="3d")
        _draw_bloch(ax, reduced_density_matrix(state, [q]), name=f"Qubit {q}")
    plt.show()

_DIVERGING = LinearSegmentedColormap.from_list("blue_gray_red", ["#257de0", "#efefef", "#dc3c3d"])

def _draw_matrix(ax, matrix, labels, limit, title):
    image = ax.imshow(matrix, cmap=_DIVERGING, vmin=-limit, vmax=limit)
    ax.set_xticks(range(len(labels)), labels, rotation=90 if len(labels) > 4 else 0)
    ax.set_yticks(range(len(labels)), labels)
    ax.set_title(title)
    if len(labels) <= 8:
        for i in range(len(labels)):
            for j in range(len(labels)):
                value = round(float(matrix[i, j]), 2) + 0.0
                ax.text(j, i, f"{value:.2f}", ha="center", va="center", fontsize=8)
    return image

def plot_density_matrix(state, qubits = None, title = "Density matrix"):
    rho = to_density_matrix(state) if qubits is None else reduced_density_matrix(state, qubits)
    n = number_of_qubits(rho)
    labels = [f"|{k:0{n}b}>" for k in range(2 ** n)]
    limit = max(np.abs(rho.real).max(), np.abs(rho.imag).max())

    size = min(9, max(3.5, 0.6 * 2 ** n))
    fig, axes = plt.subplots(1, 2, figsize=(2 * size + 1, size + 0.6), layout="constrained")
    _draw_matrix(axes[0], rho.real, labels, limit, "Real part")
    image = _draw_matrix(axes[1], rho.imag, labels, limit, "Imaginary part")
    fig.colorbar(image, ax=axes, shrink=0.8)
    if qubits is not None:
        title += f" - qubits {[int(q) for q in np.atleast_1d(qubits)]}"
    fig.suptitle(title)
    plt.show()

def plot_covariance_matrix(state, qubits = None, title = "Pauli covariance matrix"):
    rho = to_density_matrix(state)
    if qubits is None:
        qubits = range(number_of_qubits(rho))
    qubits = [int(q) for q in np.atleast_1d(qubits)]
    covariance = pauli_covariance_matrix(reduced_density_matrix(rho, qubits))
    labels = [f"{p}{q}" for q in qubits for p in "XYZ"]

    size = min(9, max(4, 0.65 * len(labels)))
    fig, ax = plt.subplots(figsize=(size + 1, size), layout="constrained")
    image = _draw_matrix(ax, covariance, labels, 1, title)
    for k in range(1, len(qubits)):
        ax.axhline(3 * k - 0.5, color="black", linewidth=1)
        ax.axvline(3 * k - 0.5, color="black", linewidth=1)
    fig.colorbar(image, ax=ax, shrink=0.8)
    plt.show()

def plot_gate_representation(gate):
    gate = np.array(gate, dtype=complex)
    if gate.shape != (2, 2) or not np.allclose(gate.imag, 0) or not np.allclose(np.linalg.eigvals(gate).imag, 0):
        raise ValueError("Only 2x2 real gates with real eigenvalues can be drawn in the plane (e.g. X, Z, H)")
    gate = gate.real
    rng = np.random.default_rng(0)
    vectors = rng.uniform(-1, 1, size=(12, 2))      # 12 vectori aleatori în plan

    plt.figure(figsize=(5, 5))
    for v in vectors:
        w = gate @ v
        plt.arrow(0, 0, v[0], v[1], color="lightgray", width=0.005, length_includes_head=True)
        plt.arrow(0, 0, w[0], w[1], color="tab:blue", alpha=0.5, width=0.005, length_includes_head=True)
        plt.plot([v[0], w[0]], [v[1], w[1]], ":", color="gray", linewidth=0.7)   # unde a „sărit” vârful

    eigenvalues, eigenvectors = np.linalg.eig(gate)
    for k in range(len(eigenvalues)):
        v = np.real(eigenvectors[:, k])
        w = gate @ v
        plt.arrow(0, 0, v[0], v[1], color="black", width=0.015, length_includes_head=True)
        plt.arrow(0, 0, w[0], w[1], color="red", width=0.008, length_includes_head=True,
                  label=f"λ = {np.real(eigenvalues[k]):.2f}")

    plt.axhline(0, color="gray", linewidth=0.5)
    plt.axvline(0, color="gray", linewidth=0.5)
    plt.gca().set_aspect("equal")
    plt.xlim(-1.6, 1.6); plt.ylim(-1.6, 1.6)
    plt.legend(loc="upper left", fontsize=8)
    plt.title("gri: v   albastru: gate·v\nnegru: vector propriu   roșu: gate·vector propriu", fontsize=9)
    plt.tight_layout()
    plt.show()

def plot_state_amplitudes(state):
    state = np.array(state, dtype=complex)
    x = np.arange(len(state))
    width = 0.4
    plt.figure(figsize=(max(4, len(state) * 0.6), 3.5))
    plt.bar(x - width / 2, state.real, width, label="Real")
    plt.bar(x + width / 2, state.imag, width, label="Imaginary")
    plt.axhline(0, color="black", linewidth=0.8)
    plt.ylim(-1, 1)
    plt.xlabel("Basis state")
    plt.ylabel("Amplitude")
    plt.title("State amplitudes")
    plt.legend()
    plt.tight_layout()
    plt.show()

def plot_tomography_accuracy(states, shots_values, repeats = 30):
    plt.figure(figsize=(7, 4.5))
    for (name, state), marker in zip(states.items(), cycle("osD^vP")):
        errors = tomography_errors(state, shots_values, repeats)
        plt.loglog(shots_values, errors, marker=marker, linewidth=2, label=name)

    plt.xlabel("Shots per basis")
    plt.ylabel("Mean infidelity (1 - F)")
    plt.title(f"Tomography error vs number of measurements ({repeats} repeats)")
    plt.grid(True, color="lightgray", linewidth=0.5)
    plt.legend()
    plt.tight_layout()
    plt.show()

def _format_percent(value):
    if 1e-10 < value < 0.00005:
        return "<0.01%"
    return f"{100 * value:.2f}%"

def _format_change(value):
    points = round(100 * value, 2)
    if points == 0:
        return "0.00"
    return f"▲ +{points:.2f}" if points > 0 else f"▼ −{-points:.2f}"

def _statistics_columns(statistics):
    trajectories = statistics.method == "trajectories"
    columns = [("State", "one bit per qubit, starting with qubit 0"),
               ("Ideal", "chance of this state without noise"),
               ("With noise", f"average chance over {statistics.shots:,} noisy runs" if trajectories
                else "exact chance of this state with noise")]
    if trajectories:
        columns.append(("Uncertainty", "standard error of the noisy average"))
    columns.append(("Change", "with noise minus ideal, in percentage points"))
    columns.append(("Detector reads", "how often this result was read, with readout errors" if trajectories
                    else "chance of reading this result, with readout errors"))
    return columns

def _statistics_rows(statistics, max_rows):
    if max_rows < 1:
        raise ValueError("The table needs at least one row")
    importance = np.maximum(np.maximum(statistics.ideal_probabilities, statistics.noisy_probabilities),
                            statistics.read_probabilities)
    shown = np.sort(np.argsort(-importance, kind="stable")[:max_rows])
    hidden = np.setdiff1d(np.arange(len(importance)), shown)

    groups = [(f"|{statistics.states[index]}⟩", [index]) for index in shown]
    if len(hidden) > 0:
        groups.append((f"{len(hidden)} other states", hidden))

    rows = []
    for label, indices in groups:
        ideal = statistics.ideal_probabilities[indices].sum()
        noisy = statistics.noisy_probabilities[indices].sum()
        rows.append({"label": label, "ideal": ideal, "noisy": noisy, "change": noisy - ideal,
                     "uncertainty": statistics.uncertainties[indices[0]]
                     if statistics.uncertainties is not None and len(indices) == 1 else None,
                     "read": statistics.read_probabilities[indices].sum(),
                     "count": int(statistics.read_counts[indices].sum())
                     if statistics.read_counts is not None else None})
    return rows

def _statistics_summary(statistics):
    method = "Density matrix" if statistics.method == "density_matrix" else "Repeated trajectories"
    runs = "exact calculation" if statistics.shots is None else f"{statistics.shots:,} random runs, averaged"
    return [("Method", method, runs),
            ("Fidelity", _format_percent(statistics.fidelity), "closeness to the ideal state; 100% = identical"),
            ("Purity", f"{statistics.purity:.3f}",
             f"1 = pure state; {1 / 2 ** statistics.n_qubits:.3g} = fully mixed")]

_TABLE_STYLE = """
<style>
.noisy-evolution { --surface: #ffffff; --ink: #191919; --secondary: #666666; --line: #e7e7e7; --track: #efefef;
  --ideal: #898781; --noisy: #257de0; display: inline-block; max-width: 100%; box-sizing: border-box; overflow-x: auto;
  background: var(--surface); color: var(--ink); border: 1px solid var(--line); border-radius: 12px; padding: 20px 24px;
  font-family: system-ui, -apple-system, "Segoe UI", sans-serif; font-size: 14px; line-height: 1.4; }
.vscode-dark .noisy-evolution, .vscode-high-contrast:not(.vscode-high-contrast-light) .noisy-evolution,
[data-jp-theme-light="false"] .noisy-evolution { --surface: #191919; --ink: #efefef; --secondary: #9c9c9c;
  --line: #303030; --track: #383838; --noisy: #338ced; }
.noisy-evolution .title { font-size: 18px; font-weight: 600; margin-bottom: 14px; }
.noisy-evolution .summary { display: flex; flex-wrap: wrap; gap: 12px 36px; margin-bottom: 18px; }
.noisy-evolution .summary .value { font-size: 20px; font-weight: 600; }
.noisy-evolution .note { color: var(--secondary); font-size: 12px; font-weight: 400; }
.noisy-evolution table { border-collapse: collapse; margin: 0; color: inherit; font-size: 14px; }
.noisy-evolution table tr, .noisy-evolution table tr:nth-child(even) { background: transparent; }
.noisy-evolution table tbody tr:hover { background: var(--track); }
.noisy-evolution table th, .noisy-evolution table td { border: 0; border-bottom: 1px solid var(--line);
  padding: 9px 12px; text-align: left; vertical-align: top; color: inherit; background: transparent; }
.noisy-evolution table th { font-weight: 600; }
.noisy-evolution table th .note { width: 115px; white-space: normal; }
.noisy-evolution table td { font-variant-numeric: tabular-nums; white-space: nowrap; }
.noisy-evolution table td.state { font-family: ui-monospace, monospace; font-weight: 600; }
.noisy-evolution table tfoot td { border-bottom: 0; font-weight: 600; }
.noisy-evolution .track { width: 115px; height: 6px; margin-top: 5px; border-radius: 3px; background: var(--track); }
.noisy-evolution tr:hover .track { background: var(--line); }
.noisy-evolution .bar { height: 6px; border-radius: 3px; }
</style>
"""

def statistics_table_html(statistics, max_rows = 16):
    def probability_cell(value, color, note = ""):
        note = f' <span class="note">{note}</span>' if note else ""
        return (f'<td>{_format_percent(value).replace("<", "&lt;")}{note}<div class="track">'
                f'<div class="bar" style="width:{100 * min(value, 1):.2f}%;background:var(--{color})"></div></div></td>')

    summary = "".join(f'<div><div class="note">{name}</div><div class="value">{value}</div>'
                      f'<div class="note">{note}</div></div>' for name, value, note in _statistics_summary(statistics))
    header = "".join(f'<th scope="col">{name}<div class="note">{note}</div></th>'
                     for name, note in _statistics_columns(statistics))

    trajectories = statistics.method == "trajectories"
    rows = _statistics_rows(statistics, max_rows)
    body = ""
    for row in rows:
        body += f'<tr><td class="state">{row["label"]}</td>'
        body += probability_cell(row["ideal"], "ideal") + probability_cell(row["noisy"], "noisy")
        if trajectories:
            body += "<td>–</td>" if row["uncertainty"] is None else f'<td>± {_format_percent(row["uncertainty"]).replace("<", "&lt;")}</td>'
        body += f'<td>{_format_change(row["change"])}</td>'
        body += probability_cell(row["read"], "noisy", f'{row["count"]:,} times' if trajectories else "") + "</tr>"

    total_read = _format_percent(sum(row["read"] for row in rows))
    if trajectories:
        total_read += f' <span class="note">{statistics.shots:,} times</span>'
    footer = (f'<tr><td>Total</td><td>{_format_percent(sum(row["ideal"] for row in rows))}</td>'
              f'<td>{_format_percent(sum(row["noisy"] for row in rows))}</td>'
              f'{"<td></td>" if trajectories else ""}<td></td><td>{total_read}</td></tr>')
    return (f'{_TABLE_STYLE}<div class="noisy-evolution"><div class="title">Noisy evolution: output statistics</div>'
            f'<div class="summary">{summary}</div><table><thead><tr>{header}</tr></thead>'
            f'<tbody>{body}</tbody><tfoot>{footer}</tfoot></table></div>')

def _text_table(lines):
    widths = [max(len(line[k]) for line in lines) for k in range(len(lines[0]))]
    table = ["  ".join(cell.ljust(width) for cell, width in zip(line, widths)).rstrip() for line in lines]
    table.insert(1, "  ".join("─" * width for width in widths))
    return table

def statistics_table_text(statistics, max_rows = 16):
    trajectories = statistics.method == "trajectories"
    columns = _statistics_columns(statistics)
    lines = [[name for name, _ in columns]]
    for row in _statistics_rows(statistics, max_rows):
        line = [row["label"], _format_percent(row["ideal"]), _format_percent(row["noisy"])]
        if trajectories:
            line.append("–" if row["uncertainty"] is None else f"± {_format_percent(row['uncertainty'])}")
        line.append(_format_change(row["change"]))
        line.append(_format_percent(row["read"]) + (f" ({row['count']:,} times)" if trajectories else ""))
        lines.append(line)

    table = _text_table(lines)
    summary = [f"{name}: {value} ({note})" for name, value, note in _statistics_summary(statistics)]
    legend = [f"{name}: {note}" for name, note in columns]
    return "\n".join(["Noisy evolution: output statistics", *summary, "", *table, "", *legend])

def _show_html_or_text(html, text):
    try:
        from IPython import get_ipython
        from IPython.display import HTML, display
        in_notebook = get_ipython() is not None and hasattr(get_ipython(), "kernel")
    except ImportError:
        in_notebook = False
    if in_notebook:
        display(HTML(html))
    else:
        print(text)

def show_statistics_table(statistics, max_rows = 16):
    _show_html_or_text(statistics_table_html(statistics, max_rows), statistics_table_text(statistics, max_rows))

def show_table(result):
    _show_html_or_text(result._repr_html_(), repr(result))

_VERDICT_MARKS = {"Corrected": "✓", "No damage": "○", "Not corrected": "✗"}

_DEMONSTRATION_NOTES = ["Error: I = nothing, X = bit flip, Z = phase flip, Y = both; one letter per data qubit",
                        "Worst fidelity: the lowest over all input states; 100% = always recovered",
                        "No damage: the error does not change the encoded state, so there is nothing to correct"]

def _demonstration_notes(demonstration):
    if demonstration.circuit_qubit is None:
        return _DEMONSTRATION_NOTES
    return [f"The error is placed at the end of the circuit, on qubit {demonstration.circuit_qubit}",
            _DEMONSTRATION_NOTES[0], "Fidelity: closeness to the ideal state of the circuit",
            "No damage: the error does not change this state, so there is nothing to correct"]

def _fidelity_title(demonstration):
    return "Worst fidelity" if demonstration.circuit_qubit is None else "Fidelity"

def _error_description(error):
    names = {"X": "bit flip", "Z": "phase flip", "Y": "bit and phase flip"}
    parts = []
    for pauli, name in names.items():
        qubits = [str(qubit) for qubit, letter in enumerate(error) if letter == pauli]
        if qubits:
            parts.append(f"{name} on {', '.join(qubits)}")
    return "; ".join(parts) if parts else "no error"

def _grouped_table_html(title, notes, first_column, groups, rows):
    border = "border-left:1px solid var(--line)"
    top = f'<th scope="col" rowspan="2">{first_column}</th>'
    top += "".join(f'<th scope="colgroup" colspan="{len(columns)}" style="{border}">{name}</th>' for name, columns in groups)
    second = "".join(f'<th scope="col" style="{border if k == 0 else ""}">{column}</th>'
                     for _, columns in groups for k, column in enumerate(columns))
    starts = {sum(len(columns) for _, columns in groups[:k]) for k in range(len(groups))}
    body = "".join(f'<tr><td>{row[0]}</td>'
                   + "".join(f'<td style="{border if k in starts else ""}">{cell}</td>' for k, cell in enumerate(row[1:]))
                   + "</tr>" for row in rows)
    notes = "".join(f'<div class="note">{note}</div>' for note in notes)
    return (f'{_TABLE_STYLE}<div class="noisy-evolution"><div class="title">{title}</div>'
            f'<table><thead><tr>{top}</tr><tr>{second}</tr></thead><tbody>{body}</tbody></table>'
            f'<div style="margin-top:14px">{notes}</div></div>')

def demonstration_table_html(demonstration):
    rows = []
    for row in demonstration.rows:
        cells = [f'<b>{row["error"]}</b><div class="note">{_error_description(row["error"])}</div>']
        for result in row["results"]:
            verdict = f'{_VERDICT_MARKS[result["verdict"]]} {result["verdict"]}'
            cells += [result["syndrome"], result["correction"], _format_percent(result["worst_fidelity"]),
                      f"<b>{verdict}</b>" if result["verdict"] == "Not corrected" else verdict]
        rows.append(cells)
    groups = [(name, ["Syndrome", "Correction", _fidelity_title(demonstration), "Result"]) for name in demonstration.codes]
    return _grouped_table_html("Which errors can each code correct?", _demonstration_notes(demonstration), "Error", groups, rows)

def demonstration_table_text(demonstration):
    parts = ["Which errors can each code correct?"]
    for k, name in enumerate(demonstration.codes):
        lines = [["Error", "Meaning", "Syndrome", "Correction", _fidelity_title(demonstration), "Result"]]
        for row in demonstration.rows:
            result = row["results"][k]
            lines.append([row["error"], _error_description(row["error"]), result["syndrome"], result["correction"],
                          _format_percent(result["worst_fidelity"]),
                          f'{_VERDICT_MARKS[result["verdict"]]} {result["verdict"]}'])
        parts += ["", name, *_text_table(lines)]
    return "\n".join([*parts, "", *_demonstration_notes(demonstration)])

def _comparison_notes(comparison):
    if comparison.protected_qubits is not None:
        qubits = ", ".join(str(qubit) for qubit in comparison.protected_qubits)
        return [f"Values: fidelity between the circuit with errors and the ideal circuit; protected qubits: {qubits}",
                "▲ better than unprotected, ▼ worse than unprotected",
                "Error probability: chance of an error after every gate; the gates of the code are ideal"]
    states = ("all possible input states" if comparison.n_input_states is None
              else f"{comparison.n_input_states} given input state(s)")
    return [f"Values: fidelity between input and output, averaged over {states}",
            "▲ better than unprotected, ▼ worse than unprotected",
            "Error probability: chance of an error on each data qubit; the gates of the code are ideal"]

def _comparison_cell(name, values, k):
    text = _format_percent(values[name][k])
    difference = values[name][k] - values["Unprotected"][k]
    if abs(difference) < 1e-9:
        return text
    return f"{text} {'▲' if difference > 0 else '▼'}"

def comparison_table_html(comparison):
    rows = [[f"<b>{_format_percent(probability)}</b>"]
            + [_comparison_cell(name, values, k) for values in comparison.fidelities.values() for name in values]
            for k, probability in enumerate(comparison.error_probabilities)]
    groups = [(f"{error_type} errors", list(values)) for error_type, values in comparison.fidelities.items()]
    return _grouped_table_html("Protected and unprotected qubit", _comparison_notes(comparison),
                               "Error<br>probability", groups, rows)

def comparison_table_text(comparison):
    parts = ["Protected and unprotected qubit"]
    for error_type, values in comparison.fidelities.items():
        lines = [["Error probability", *values]]
        lines += [[_format_percent(probability), *[_comparison_cell(name, values, k) for name in values]]
                  for k, probability in enumerate(comparison.error_probabilities)]
        parts += ["", f"{error_type} errors", *_text_table(lines)]
    return "\n".join([*parts, "", *_comparison_notes(comparison)])

def plot_protection_comparison(comparison):
    styles = {"Unprotected": ("#666666", "--", "o"), "Bit-flip code": ("#257de0", "-", "s"),
              "Phase-flip code": ("#f47230", "-", "^")}
    order = np.argsort(comparison.error_probabilities)
    fig, axes = plt.subplots(1, len(comparison.fidelities), figsize=(13, 4.2), sharey=True, layout="constrained")
    for ax, (error_type, values) in zip(axes, comparison.fidelities.items()):
        for name, fidelities in values.items():
            color, line, marker = styles[name]
            ax.plot(comparison.error_probabilities[order], fidelities[order], line, color=color, marker=marker,
                    linewidth=2, label=name)
        ax.set_title(f"{error_type} errors")
        ax.set_xlabel("Error probability per qubit")
        ax.grid(True, color="lightgray", linewidth=0.5)
    axes[0].set_ylabel("Average fidelity")
    fig.legend(*axes[0].get_legend_handles_labels(), loc="outside lower center", ncols=3, frameon=False)
    fig.suptitle("Protected and unprotected qubit")
    plt.show()
