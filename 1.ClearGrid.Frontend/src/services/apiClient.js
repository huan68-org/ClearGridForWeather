import axios from 'axios';

// Khi ghép nối với Backend của Đăng & Tiến ở Giai đoạn 2, đổi USE_MOCK = false
export const USE_MOCK = true;

const apiClient = axios.create({
    baseURL: 'http://localhost:5080/api',
    headers: {
        'Content-Type': 'application/json'
    }
});

export default apiClient;