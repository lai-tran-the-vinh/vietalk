import { BrowserRouter, Route, Routes } from 'react-router';
import SignIn from './pages/signin';
import SignUp from './pages/signup';
import Chat from './pages/chat';
import { Toaster } from 'sonner';
import ProtectedRoute from './components/authentication/protected-route';

const App = () => {
    return (
        <>
            <Toaster richColors />
            <BrowserRouter>
                <Routes>
                    {/* Đường dẫn công khai */}
                    <Route path="signin" element={<SignIn />} />
                    <Route path="signup" element={<SignUp />} />

                    {/* Đường dẫn bí mật */}
                    <Route element={<ProtectedRoute />}>
                        <Route path="/" element={<Chat />} />
                    </Route>
                </Routes>
            </BrowserRouter>
        </>
    );
};

export default App;
