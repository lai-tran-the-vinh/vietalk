import Logout from '@/components/authentication/logout';
import { Button } from '@/components/ui/button';
import api from '@/helpers/axios.helper';
import useAuthenticationStore from '@/stores/authentication.store';
import { toast } from 'sonner';

const Chat = () => {
    const user = useAuthenticationStore((store) => store.user);
    const handleOnClick = async () => {
        try {
            await api.get('/user/test', { withCredentials: true });
            toast.success('Ok');
        } catch (error) {
            console.error(error);
            toast.error('Thất bại.');
        }
    };
    return (
        <div>
            {user?.username}
            <Logout />
            <Button onClick={handleOnClick}>Test</Button>
        </div>
    );
};

export default Chat;
