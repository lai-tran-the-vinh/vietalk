import { Button } from 'antd';
import { useNavigate } from 'react-router';
import useAuthenticationStore from '@/stores/authentication.store';

const Logout = () => {
    const { signout } = useAuthenticationStore();
    const navigate = useNavigate();
    const handleLogout = async () => {
        try {
            await signout();
            navigate('/signin');
        } catch (error) {
            console.error(error);
        }
    };
    return <Button onClick={handleLogout}>Đăng xuất</Button>;
};

export default Logout;
