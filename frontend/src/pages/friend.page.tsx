import { useState } from "react";
import { Typography } from "antd";

type TabType = 'friends-list' | 'friend-requests';

const Friend: React.FC = () => {
    const [activeTab, setActiveTab] = useState<TabType>('friends-list');

    return <div className="w-full h-screen flex flex-col">
        <div className="flex flex-1">
            <div className="flex flex-col gap-10 border border-gray-300 w-300 py-30 px-10">
                <Typography.Text
                    onClick={() => setActiveTab('friends-list')}
                    className={`cursor-pointer py-12 px-16 rounded-lg ${activeTab === 'friends-list' ? 'bg-primary/15' : 'hover:bg-gray-100'}`}
                >
                    Danh sách bạn bè
                </Typography.Text>
                <Typography.Text
                    onClick={() => setActiveTab('friend-requests')}
                    className={`cursor-pointer py-12 px-16 rounded-lg ${activeTab === 'friend-requests' ? 'bg-primary/15' : 'hover:bg-gray-100'}`}
                >
                    Lời mời kết bạn
                </Typography.Text>
            </div>

            <div className="flex-1">
                {activeTab === 'friends-list' && (
                    <div>
                        {/* Danh sách bạn bè */}
                    </div>
                )}

                {activeTab === 'friend-requests' && (
                    <div>
                        {/* Lời mời kết bạn đã gửi và đã nhận */}
                    </div>
                )}
            </div>
        </div>

    </div>;
};

export default Friend;