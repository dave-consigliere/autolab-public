from fastapi import APIRouter

from backend.app.services import (
    run_first_order_simulation,
    run_frequency_analysis,
    run_general_simulation,
    run_pid_simulation,
    run_second_order_simulation,
)
from backend.app.schemas.request import (
    FirstOrderParams,
    FreqParams,
    GeneralParams,
    PIDParams,
    SecondOrderParams,
)

router = APIRouter()


@router.post("/simulate/first-order")
def simulate_first_order(params: FirstOrderParams):
    return run_first_order_simulation(params.K, params.tau, params.duration)


@router.post("/simulate/second-order")
def simulate_second_order(params: SecondOrderParams):
    return run_second_order_simulation(params.K, params.omega_n, params.zeta, params.duration)


@router.post("/simulate/pid")
def simulate_pid(params: PIDParams):
    return run_pid_simulation(
        params.process_K,
        params.process_tau,
        params.Kp,
        params.Ki,
        params.Kd,
        params.duration,
        params.dist_time,
        params.dist_amp,
    )


@router.post("/simulate/general")
def simulate_general(params: GeneralParams):
    return run_general_simulation(params.num, params.den, params.duration)


@router.post("/simulate/frequency")
def simulate_frequency(params: FreqParams):
    return run_frequency_analysis(params.K, params.omega_n, params.zeta)
