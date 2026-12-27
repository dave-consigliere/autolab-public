import type { AxiosResponse } from 'axios';
import { axiosInstance } from './axiosInstance';

export function postSimulateFirstOrder(
  payload: unknown
): Promise<AxiosResponse<unknown>> {
  return axiosInstance.post('/simulate/first-order', payload);
}

export function postSimulateSecondOrder(
  payload: unknown
): Promise<AxiosResponse<unknown>> {
  return axiosInstance.post('/simulate/second-order', payload);
}

export function postSimulateGeneral(
  payload: unknown
): Promise<AxiosResponse<unknown>> {
  return axiosInstance.post('/simulate/general', payload);
}

export function postSimulatePid(
  payload: unknown
): Promise<AxiosResponse<unknown>> {
  return axiosInstance.post('/simulate/pid', payload);
}

export function postSimulateFrequency(
  payload: unknown
): Promise<AxiosResponse<unknown>> {
  return axiosInstance.post('/simulate/frequency', payload);
}
