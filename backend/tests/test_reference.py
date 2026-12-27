import math
import subprocess
import sys
from pathlib import Path

import numpy as np
import pytest
from fastapi.testclient import TestClient
from scipy.integrate import solve_ivp

from backend.main import app

client = TestClient(app, raise_server_exceptions=False)


def post(route, **params):
    response = client.post(f"/simulate/{route}", json=params)
    assert response.status_code == 200, response.text
    return response.json()


def test_first_order_matches_theory():
    r = post("first-order", K=2, tau=1.5)
    t = np.array(r["time"])
    np.testing.assert_allclose(r["amplitude"], 2 * (1 - np.exp(-t / 1.5)), atol=1e-9)
    assert r["metrics"]["tr_5"] == pytest.approx(1.5 * math.log(20), abs=2e-3)


@pytest.mark.parametrize("duration", [10, 50])
@pytest.mark.parametrize("omega_n", [1, 5, 20])
@pytest.mark.parametrize("zeta", [0.1, 0.4, 0.7])
@pytest.mark.parametrize("K", [-1, 2])
def test_overshoot_does_not_depend_on_duration_or_sign(duration, omega_n, zeta, K):
    r = post("second-order", K=K, omega_n=omega_n, zeta=zeta, duration=duration)
    theory = 100 * math.exp(-math.pi * zeta / math.sqrt(1 - zeta**2))
    assert r["metrics"]["overshoot"] == pytest.approx(theory, abs=0.6)


def test_unstable_system_has_no_metrics():
    r = post("general", num=[1], den=[1, -1])
    assert r["stable"] is False
    assert r["metrics"] == {"overshoot": None, "tr_5": None, "tm": None}


def test_settling_not_reached_is_reported():
    assert post("second-order", K=1, omega_n=1, zeta=0.05)["metrics"]["tr_5"] is None


def test_pid_disturbance_matches_direct_integration():
    r = post("pid", process_K=2, process_tau=1.5, Kp=2, Ki=1, Kd=0, dist_time=5, dist_amp=-1)
    T = np.array(r["time"])

    def f(d):
        return lambda t, x: [(-x[0] + 2 * (2 * (1 - x[0]) + x[1] + d)) / 1.5, 1 - x[0]]

    first = solve_ivp(f(0), [0, 5], [0, 0], t_eval=T[T < 5], rtol=1e-10, atol=1e-12)
    state = solve_ivp(f(0), [0, 5], [0, 0], rtol=1e-10, atol=1e-12).y[:, -1]
    second = solve_ivp(f(-1), [5, 10], state, t_eval=T[T >= 5], rtol=1e-10, atol=1e-12)
    np.testing.assert_allclose(r["amplitude"], np.r_[first.y[0], second.y[0]], atol=1e-3)


@pytest.mark.parametrize(
    "route, params",
    [
        ("general", {"num": [1, 2, 1], "den": [1, 1]}),
        ("general", {"num": [1], "den": [0]}),
        ("general", {"num": [], "den": [1]}),
        ("general", {"num": [1], "den": [1, -800], "duration": 50}),
        ("first-order", {"K": 1, "tau": 0}),
        ("first-order", {"K": 1, "tau": 1, "duration": -5}),
        ("second-order", {"K": 1, "omega_n": 0, "zeta": 0.5}),
        ("frequency", {"K": 0, "omega_n": 5, "zeta": 0.5}),
    ],
)
def test_invalid_input_is_refused_with_a_message(route, params):
    response = client.post(f"/simulate/{route}", json=params)
    assert response.status_code == 422
    assert response.json()["detail"]


def test_resonance_peak():
    zeta = 0.01
    r = post("frequency", K=2, omega_n=20, zeta=zeta)
    peak = 20 * math.log10(2 / (2 * zeta * math.sqrt(1 - zeta**2)))
    assert max(r["magnitude"]) == pytest.approx(peak, abs=0.05)


@pytest.mark.parametrize("folder, target", [("..", "backend.main"), (".", "main")])
def test_starts_from_root_and_from_backend_folder(folder, target):
    # START.bat et Render lancent « main:app » depuis backend, le README depuis la racine.
    cwd = Path(__file__).resolve().parents[1] / folder
    subprocess.run([sys.executable, "-c", f"import {target}"], cwd=cwd, check=True)
