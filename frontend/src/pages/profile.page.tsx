import React from 'react';
import { Button, Flex, Typography, List } from 'antd';
import {
    UserOutlined,
    RightOutlined,
    SettingOutlined,
} from '@ant-design/icons';
import Avatar from 'react-avatar';
import useAuthenticationStore from '@/stores/authentication.store';

const ProfilePage: React.FC = () => {
    const user = useAuthenticationStore((store: any) => store.user);
    const signout = useAuthenticationStore((store: any) => store.signout);

    return (
        <div className="flex flex-col h-full overflow-y-auto">
            <div className="bg-white p-20 flex items-center gap-10 border-b border-gray-100">
                <Avatar
                    name={user?.displayName}
                    size="50"
                    round={true}
                    maxInitials={2}
                    src={user?.avatarUrl}
                />
                <Flex vertical>
                    <Typography.Text className="mb-0! text-xl! p-0!">
                        {user?.displayName || user?.username}
                    </Typography.Text>
                    {/* <Typography.Text className="text-gray-500! p-0!">
                        @{user?.username}
                    </Typography.Text> */}
                </Flex>
            </div>

            <div className="mt-10 bg-white">
                <List
                    dataSource={[
                        {
                            icon: <UserOutlined className="text-blue-500" />,
                            label: 'Thông tin cá nhân',
                        },
                        {
                            icon: <SettingOutlined className="text-gray-500" />,
                            label: 'Cài đặt',
                        },
                    ]}
                    renderItem={(item) => (
                        <List.Item className="px-20! cursor-pointer hover:bg-gray-50 transition-colors">
                            <Flex align="center" gap={12} className="w-full">
                                {item.icon}
                                <Typography.Text className="flex-1">
                                    {item.label}
                                </Typography.Text>
                                <RightOutlined className="text-gray-300 text-xs" />
                            </Flex>
                        </List.Item>
                    )}
                />
            </div>

            <div className="mt-auto p-20 mb-safe">
                <Button
                    danger
                    type="primary"
                    block
                    size="large"
                    onClick={signout}
                    className="h-40! rounded-full! shadow-none!"
                >
                    Đăng xuất
                </Button>
            </div>
        </div>
    );
};

export default ProfilePage;
