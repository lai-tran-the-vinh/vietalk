import { Button } from 'antd'
import api from '@/helpers/axios.helper';
import useMessageStore from '@/stores/message.store';
import Logout from '@/components/authentication/logout.component';
import useAuthenticationStore from '@/stores/authentication.store';

const Chat = () => {
    const user = useAuthenticationStore((store) => store.user);
    const messageStore = useMessageStore();
    const handleOnClick = async () => {
        try {
            await api.get('/user/test', { withCredentials: true });
            messageStore.success('Ok');
        } catch (error) {
            console.error(error);
            messageStore.error('Thất bại.');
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
