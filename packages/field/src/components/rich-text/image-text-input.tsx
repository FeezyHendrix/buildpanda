import { useRef, useState, type ReactNode } from 'react';
import { TextInput, type TextInputProps } from "@/platform/browser";
import { appendImage, contentParts, removeImage, textWithImages, textWithoutImages } from '@buildpanda/rich-content';
import { useFieldSession } from '@/lib/field-session';
import { Text } from '@/components/atoms/text';
import { Button } from '@/components/atoms/button';
import { AttachmentButtons } from './attachment-buttons';
import { ContentImage } from './rich-content';
/** The same text contract as TextInput, with durable image references added. */
export function ImageTextInput({ value = '', onChangeText, editable, action, ...props }: TextInputProps & {
    /** Sits at the end of the attachment row: a comment box puts Send there. */
    action?: ReactNode;
    className?: string;
}) {
    const { projectId } = useFieldSession();
    const [error, setError] = useState('');
    const latest = useRef(value);
    latest.current = value;
    const images = contentParts(value).flatMap((part) => part.type === 'image' ? [part.image] : []);
    function change(next: string) {
        if (editable === false)
            return;
        if (props.maxLength && next.length > props.maxLength) {
            setError(`This field allows ${props.maxLength} characters, including image references.`);
            return;
        }
        onChangeText?.(next);
    }
    return <div className="field-stack min-w-0 flex-1 gap-2">
    <TextInput {...props} editable={editable} value={textWithoutImages(value)} onChangeText={(next) => change(textWithImages(next, latest.current))}/>
    {images.map((image, index) => <div className="field-stack" key={`${image.fileId}:${index}`}>
      <ContentImage image={image} projectId={projectId}/>
      {editable !== false ? <Button variant="ghost" onPress={() => change(removeImage(latest.current, image.fileId))}>{`Remove ${image.name}`}</Button> : null}
    </div>)}
    <div className="flex items-center justify-between gap-2">
      {projectId && editable !== false ? <AttachmentButtons projectId={projectId} imagesOnly imageCount={images.length} onError={setError} onUploaded={(file) => {
                try {
                    change(appendImage(latest.current, { fileId: file.id, name: file.fileName }));
                }
                catch (error) {
                    setError(error instanceof Error ? error.message : 'Could not add image.');
                }
            }}/> : <span/>}
      {action}
    </div>
    {error ? <Text tone="danger" className="text-xs">{error}</Text> : null}
  </div>;
}
