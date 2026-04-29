import { Flex, Typography, Dropdown, type MenuProps } from 'antd';
import { Outlet, useNavigate, useMatch } from 'react-router';
import {
    MessageOutlined,
    UserOutlined,
    LogoutOutlined,
} from '@ant-design/icons';
import Avatar from 'react-avatar';
import useAuthenticationStore from '@/stores/authentication.store';
import useChatStore from '@/stores/chat.store';

const AppLayout: React.FC = () => {
    const navigate = useNavigate();
    const isChat = useMatch('/chat') !== null;
    const isFriends = useMatch('/friends') !== null;
    const isProfile = useMatch('/profile') !== null;
    const user = useAuthenticationStore((store: any) => store.user);
    const signout = useAuthenticationStore((store: any) => store.signout);
    const selectedConversation = useChatStore(
        (store) => store.selectedConversation
    );

    const navItems = [
        {
            key: 'chat',
            icon: <MessageOutlined />,
            label: 'Đoạn chat',
            active: isChat,
            path: '/chat',
        },
        {
            key: 'friends',
            icon: <UserOutlined />,
            label: 'Bạn bè',
            active: isFriends,
            path: '/friends',
        },
        {
            key: 'profile',
            icon: (
                <Avatar
                    size="24"
                    round={true}
                    src={user?.avatarUrl}
                    name={user?.displayName}
                    maxInitials={2}
                />
            ),
            label: 'Cá nhân',
            active: isProfile,
            path: '/profile',
        },
    ];

    const profileMenuItems: MenuProps['items'] = [
        {
            key: 'profile',
            label: 'Xem trang cá nhân',
            icon: <UserOutlined />,
            onClick: () => navigate('/profile'),
        },
        {
            type: 'divider',
        },
        {
            key: 'logout',
            label: 'Đăng xuất',
            icon: <LogoutOutlined />,
            danger: true,
            onClick: signout,
        },
    ];

    return (
        <div className="flex flex-col md:flex-row h-svh w-full overflow-hidden bg-white">
            {/* Sidebar cho Desktop */}
            <div className="hidden md:flex shrink-0 w-65 bg-white border-r border-gray-300 flex-col items-center py-10">
                <Dropdown
                    menu={{ items: profileMenuItems }}
                    trigger={['click']}
                    placement="bottomRight"
                >
                    <div className="flex flex-col items-center cursor-pointer mb-30">
                        <Avatar
                            name={user?.displayName}
                            size="50"
                            round={true}
                            maxInitials={2}
                            src={user?.avatarUrl}
                        />
                    </div>
                </Dropdown>

                <div className="flex flex-col gap-8 items-center">
                    <div
                        className={`px-14 text-xl py-10 cursor-pointer text-primary border-primary/20 rounded-md transition-all ${
                            isChat ? 'bg-primary/15' : 'hover:bg-gray-100'
                        }`}
                        onClick={() => navigate('/chat')}
                    >
                        <MessageOutlined />
                    </div>

                    <div
                        className={`px-14 text-xl py-10 cursor-pointer text-primary border-primary/20 rounded-md transition-all ${
                            isFriends ? 'bg-primary/15' : 'hover:bg-gray-100'
                        }`}
                        onClick={() => navigate('/friends')}
                    >
                        <UserOutlined />
                    </div>
                </div>
            </div>

            {/* Nội dung chính */}
            <div className="flex-1 min-w-0 h-full overflow-hidden relative">
                <Outlet />
            </div>

            {/* Bottom Navigation cho Mobile */}
            {!selectedConversation && (
                <div className="flex md:hidden bg-white border-t border-gray-200 pb-safe shadow-[0_-2px_10px_rgba(0,0,0,0.05)]">
                    <Flex
                        className="w-full h-65"
                        justify="space-around"
                        align="center"
                    >
                        {navItems.map((item) => (
                            <div
                                key={item.key}
                                className={`flex flex-col items-center justify-center gap-1 w-full h-full cursor-pointer transition-colors ${
                                    item.active
                                        ? 'text-primary'
                                        : 'text-gray-400'
                                }`}
                                onClick={() => navigate(item.path)}
                            >
                                <div className="text-xl flex items-center justify-center h-28">
                                    {item.icon}
                                </div>
                                <Typography.Text
                                    className={`text-[11px] transition-colors ${
                                        item.active
                                            ? 'text-primary!'
                                            : 'text-gray-400!'
                                    }`}
                                >
                                    {item.label}
                                </Typography.Text>
                            </div>
                        ))}
                    </Flex>
                </div>
            )}
        </div>
    );
};

export default AppLayout;
