import type { MetadataRoute } from 'next';
import { BRAND_NAME } from '@/lib/brand';

export default function manifest(): MetadataRoute.Manifest {
	return {
		name: BRAND_NAME,
		short_name: 'CTRL',
		start_url: '/',
		display: 'browser',
		background_color: '#08101C',
		theme_color: '#08101C',
		icons: [{ src: '/icon.png', sizes: '256x256', type: 'image/png' }],
	};
}
