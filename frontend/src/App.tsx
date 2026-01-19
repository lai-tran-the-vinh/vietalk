import Chat from './pages/chat';
import { useEffect } from 'react';
import SignUp from './pages/signup';
import SignIn from './pages/signin';
import { ConfigProvider, message } from 'antd';
import useMessageStore from './stores/message.store';
import { BrowserRouter, Route, Routes } from 'react-router';
import ProtectedRoute from './components/authentication/protected-route';

const App = () => {
    const [messageApi, contextHolder] = message.useMessage();
    const setMessageApi = useMessageStore((store) => store.setMessageApi);

    useEffect(() => {
        setMessageApi(messageApi);
    }, [messageApi, setMessageApi]);

    return (
        <ConfigProvider theme={{
            token: {
                fontFamily: 'Inter, sans-serif',
                colorPrimary: '#007E6E',
            }
        }}>
            {contextHolder}
            <BrowserRouter>
                <Routes>
                    {/* Đường dẫn công khai */}
                    <Route path="signin" element={<SignIn />} />
                    <Route path="signup" element={<SignUp />} />

                    {/* Đường dẫn cần xác thực */}
                    <Route element={<ProtectedRoute />}>
                        <Route path="/" element={<Chat />} />
                    </Route>
                </Routes>
            </BrowserRouter>
        </ConfigProvider>
    );
};

export default App;
