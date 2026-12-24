import Image from 'next/image';

interface Props {
	url: string;
	alt: string;
	className: string;
}

/**
 * The CMS-managed wordmark is a wide 3:1 canvas with transparent padding, so it
 * needs its own intrinsic size rather than the square box used for icons.
 */
export default function BrandLogo({ url, alt, className }: Props) {
	return <Image src={url} alt={alt} width={288} height={96} className={`w-auto max-w-full object-contain ${className}`} />;
}
