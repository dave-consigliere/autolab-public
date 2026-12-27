import axios from 'axios';

const AUTOLAB_API_BASE_URL = 'https://autolab-api.onrender.com';

export const axiosInstance = axios.create({
  baseURL: AUTOLAB_API_BASE_URL,
});
