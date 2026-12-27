import pytest


# Tolerance policy for deterministic numeric snapshots:
# - abs handles near-zero comparisons
# - rel handles scale-sensitive comparisons
ABS_TOL = 1e-6
REL_TOL = 1e-4


def _approx(value: float):
    return pytest.approx(value, abs=ABS_TOL, rel=REL_TOL)


def test_first_order_regression_checkpoints(client):
    response = client.post(
        "/simulate/first-order",
        json={"K": 2.0, "tau": 1.5, "duration": 10.0},
    )
    assert response.status_code == 200
    payload = response.json()

    assert payload["time"][0] == _approx(0.0)
    assert payload["time"][100] == _approx(2.004008016032064)
    assert payload["time"][499] == _approx(10.0)

    assert payload["amplitude"][0] == _approx(0.0)
    assert payload["amplitude"][1] == _approx(0.02654240808788367)
    assert payload["amplitude"][10] == _approx(0.25012099392791026)
    assert payload["amplitude"][100] == _approx(1.474212512195459)
    assert payload["amplitude"][250] == _approx(1.9291270314297817)
    assert payload["amplitude"][499] == _approx(1.9974547323973255)


def test_second_order_regression_checkpoints_and_metrics(client):
    response = client.post(
        "/simulate/second-order",
        json={"K": 2.0, "omega_n": 5.0, "zeta": 0.4, "duration": 10.0},
    )
    assert response.status_code == 200
    payload = response.json()

    assert payload["amplitude"][0] == _approx(0.0)
    assert payload["amplitude"][1] == _approx(0.009769004808121153)
    assert payload["amplitude"][10] == _approx(0.7221568098809036)
    assert payload["amplitude"][100] == _approx(2.0314971035406795)
    assert payload["amplitude"][250] == _approx(2.0000824717981405)
    assert payload["amplitude"][499] == _approx(1.999999999377472)

    assert payload["metrics"]["overshoot"] == pytest.approx(25.38, abs=1e-2)
    assert payload["metrics"]["tr_5"] == pytest.approx(1.5, abs=1e-2)
    assert payload["metrics"]["tm"] == pytest.approx(0.4, abs=1e-2)


def test_pid_regression_without_disturbance(client):
    response = client.post(
        "/simulate/pid",
        json={
            "process_K": 2.0,
            "process_tau": 1.5,
            "Kp": 2.0,
            "Ki": 1.0,
            "Kd": 0.0,
            "duration": 10.0,
            "dist_time": 5.0,
            "dist_amp": 0.0,
        },
    )
    assert response.status_code == 200
    payload = response.json()

    assert payload["amplitude"][0] == _approx(0.0)
    assert payload["amplitude"][1] == _approx(0.051951641185073526)
    assert payload["amplitude"][10] == _approx(0.40796657902000494)
    assert payload["amplitude"][100] == _approx(0.9639971295757694)
    assert payload["amplitude"][250] == _approx(0.9918187665765917)
    assert payload["amplitude"][499] == _approx(0.9991955890686739)


def test_pid_disturbance_behavior_regression(client):
    common_payload = {
        "process_K": 2.0,
        "process_tau": 1.5,
        "Kp": 2.0,
        "Ki": 1.0,
        "Kd": 0.0,
        "duration": 10.0,
        "dist_time": 5.0,
    }

    baseline = client.post(
        "/simulate/pid",
        json={**common_payload, "dist_amp": 0.0},
    ).json()
    disturbed = client.post(
        "/simulate/pid",
        json={**common_payload, "dist_amp": -1.0},
    ).json()

    # Disturbance starts at dist_time ~= 5.0 -> around index 250 for 500 samples over [0,10].
    for idx in [0, 1, 10, 100, 249]:
        assert disturbed["amplitude"][idx] == _approx(baseline["amplitude"][idx])

    # Freeze representative impacted points after disturbance starts.
    assert disturbed["amplitude"][250] == _approx(0.9918187665765917)
    assert disturbed["amplitude"][499] == _approx(0.9446521259640108)
    assert disturbed["amplitude"][499] < baseline["amplitude"][499]


def test_general_regression_checkpoints_and_metrics(client):
    response = client.post(
        "/simulate/general",
        json={"num": [1.0], "den": [1.0, 2.0, 5.0], "duration": 10.0},
    )
    assert response.status_code == 200
    payload = response.json()

    assert payload["amplitude"][0] == _approx(0.0)
    assert payload["amplitude"][1] == _approx(0.00019811327677207467)
    assert payload["amplitude"][10] == _approx(0.017360871769876784)
    assert payload["amplitude"][100] == _approx(0.2277288665957201)
    assert payload["amplitude"][250] == _approx(0.2014787287869234)
    assert payload["amplitude"][499] == _approx(0.19999214985558506)

    assert payload["metrics"]["overshoot"] == pytest.approx(20.78, abs=1e-2)
    assert payload["metrics"]["tr_5"] == pytest.approx(2.34, abs=1e-2)
    assert payload["metrics"]["tm"] == pytest.approx(0.92, abs=1e-2)


def test_frequency_regression_checkpoints(client):
    response = client.post(
        "/simulate/frequency",
        json={"K": 2.0, "omega_n": 5.0, "zeta": 0.4},
    )
    assert response.status_code == 200
    payload = response.json()

    assert payload["omega"][0] == _approx(0.01)
    assert payload["omega"][500] == _approx(3.18055201533292)
    assert payload["omega"][999] == _approx(1000.0)

    assert payload["magnitude"][0] == _approx(6.020623538894214)
    assert payload["magnitude"][500] == _approx(8.142984578088745)
    assert payload["magnitude"][999] == _approx(-86.02045225335993)

    assert payload["phase"][0] == _approx(-0.09167353568673116)
    assert payload["phase"][500] == _approx(-40.52224027639971)
    assert payload["phase"][999] == _approx(-179.77081237461638)

    assert payload["real"][0] == _approx(2.000002879983667)
    assert payload["real"][500] == _approx(1.9411125083041016)
    assert payload["real"][999] == _approx(-5.000044998404917e-05)

    assert payload["imag"][0] == _approx(-0.003200017408043499)
    assert payload["imag"][500] == _approx(-1.6591702323140063)
    assert payload["imag"][999] == _approx(-2.0000680010620246e-07)
