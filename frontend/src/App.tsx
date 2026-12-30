import { useEffect } from 'react';
import Chat from './pages/chat.page';
import Friend from './pages/friend.page';
import SignIn from './pages/sign-in.page';
import SignUp from './pages/sign-up.page';
import ForgotPassword from './pages/forgot-password.page';
import Profile from './pages/profile.page';
import SearchPage from './pages/search.page';
import FeedPage from './pages/feed.page';
import AppLayout from './layouts/app.layout';
import { ConfigProvider, message } from 'antd';
import { ConfigProvider as AvatarConfigProvider } from 'react-avatar';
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
    <AvatarConfigProvider
      colors={[
        '#2B7CB3',
        '#0E8A7D',
        '#4F6BD8',
        '#006994',
        '#3B82F6',
        '#6366F1',
        '#0D9488',
        '#64748B',
      ]}
    >
      <ConfigProvider
        theme={{
          token: {
            fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
            colorPrimary: '#006994',
            colorError: '#C83232',
            colorText: '#18202A',
            colorTextSecondary: '#4B5563',
            colorTextTertiary: '#5C6672',
            colorTextPlaceholder: '#5C6672',
            fontWeightStrong: 500,
          },
          components: {
            Button: {
              fontWeight: 500,
            },
            Modal: {
              titleColor: '#18202A',
            },
            Select: {
              optionSelectedBg: 'rgba(0, 105, 148, 0.14)',
              optionSelectedColor: '#006994',
              optionActiveBg: 'rgba(0, 0, 0, 0.04)',
            },
          },
        }}
      >
      {contextHolder}
      <BrowserRouter>
        <Routes>
          {/* Đường dẫn công khai */}
          <Route path="signin" element={<SignIn />} />
          <Route path="signup" element={<SignUp />} />
          <Route path="forgot-password" element={<ForgotPassword />} />

          {/* Đường dẫn cần xác thực */}
          <Route element={<ProtectedRoute />}>
            <Route element={<AppLayout />}>
              <Route index element={<Navigate to="/chat" replace />} />
              <Route path="chat" element={<Chat />} />
              <Route path="friends" element={<Friend />} />
              <Route path="feed" element={<FeedPage />} />
              <Route path="search" element={<SearchPage />} />
              <Route path="profile" element={<Profile />} />
              <Route path="profile/:userId" element={<Profile />} />
            </Route>
          </Route>
        </Routes>
      </BrowserRouter>
    </ConfigProvider>
    </AvatarConfigProvider>
  );
};

export default App;
