import { useEffect } from 'react';
import Chat from './pages/chat.page';
import Friend from './pages/friend.page';
import SignIn from './pages/sign-in.page';
import SignUp from './pages/sign-up.page';
import AppLayout from './layouts/app.layout';
import { ConfigProvider, message } from 'antd';
import useMessageStore from './stores/message.store';
import { BrowserRouter, Route, Routes, Navigate } from 'react-router';
import ProtectedRoute from './components/authentication/protected-route.component';

const App: React.FC = () => {
    const [messageApi, contextHolder] = message.useMessage();
    const setMessageApi = useMessageStore((store) => store.setMessageApi);

    useEffect(() => {
        setMessageApi(messageApi);
    }, [messageApi, setMessageApi]);

    return (
        <ConfigProvider
            theme={{
                token: {
                    fontFamily: 'SF Pro Display, sans-serif',
                    colorPrimary: '#007E6E',
                },
            }}
        >
            {contextHolder}
            <BrowserRouter>
                <Routes>
                    {/* Đường dẫn công khai */}
                    <Route path="signin" element={<SignIn />} />
                    <Route path="signup" element={<SignUp />} />

                    {/* Đường dẫn cần xác thực */}
                    <Route element={<ProtectedRoute />}>
                        <Route element={<AppLayout />}>
                            <Route
                                index
                                element={<Navigate to="/chat" replace />}
                            />
                            <Route path="chat" element={<Chat />} />
                            <Route path="friends" element={<Friend />} />
                            <Route
                                path="profile"
                                element={
                                    <div className="flex items-center justify-center h-full">
                                        Trang cá nhân (Đang phát triển)
                                    </div>
                                }
                            />
                        </Route>
                    </Route>
                </Routes>
            </BrowserRouter>
        </ConfigProvider>
    );
};

export default App;
