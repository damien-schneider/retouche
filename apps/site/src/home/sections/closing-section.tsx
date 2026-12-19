import { Heading } from "../../ui/heading";
import { Text } from "../../ui/text";
import { CopyButton } from "../copy-prompt";

export function ClosingSection() {
  return (
    <section
      aria-labelledby="closing-title"
      className="px-6 @3xl:px-10 @6xl:px-16"
    >
      <div className="border-line flex flex-col items-center border-t pt-24 pb-28 text-center @3xl:pt-32 @3xl:pb-36">
        <Heading id="closing-title" size="closing">
          Keep the type you designed.
        </Heading>
        <div className="mt-14">
          <Text size="lede">
            Give your agent one prompt, then open localhost.
          </Text>
        </div>
        <CopyButton className="mt-7" size="large" variant="primary" />
        <p className="text-muted mt-4 text-[13px]/5">
          Free and open source, under the MIT License.
        </p>
      </div>
    </section>
  );
}
