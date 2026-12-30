import express from 'express';
import StoryController from '../controllers/story.controller';

const router = express.Router();

router.get('/', StoryController.getStoryFeed);
router.post('/', StoryController.createStory);
router.post('/:storyId/view', StoryController.markViewed);
router.post('/:storyId/react', StoryController.reactStory);
router.get('/:storyId/viewers', StoryController.getStoryViewers);
router.patch('/:storyId/privacy', StoryController.updateStoryPrivacy);
router.delete('/:storyId', StoryController.deleteStory);

export default router;
