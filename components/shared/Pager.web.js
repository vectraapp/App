import React, { forwardRef, useImperativeHandle, useRef, useState } from 'react';
import { ScrollView, View } from 'react-native';

// Web (laptop browser): react-native-pager-view is native only, so this is a horizontal
// paging scroller with the same props and setPage() call.
const Pager = forwardRef(function Pager({ children, initialPage = 0, onPageSelected, style }, ref) {
  const scroller = useRef(null);
  const [width, setWidth] = useState(0);
  const pages = React.Children.toArray(children);

  useImperativeHandle(ref, () => ({
    setPage: (index) => scroller.current?.scrollTo({ x: index * width, animated: true }),
  }), [width]);

  const handleScrollEnd = (e) => {
    if (!width) return;
    const position = Math.round(e.nativeEvent.contentOffset.x / width);
    onPageSelected?.({ nativeEvent: { position } });
  };

  return (
    <ScrollView
      ref={scroller}
      horizontal
      pagingEnabled
      showsHorizontalScrollIndicator={false}
      contentOffset={{ x: initialPage * width, y: 0 }}
      onMomentumScrollEnd={handleScrollEnd}
      onScrollEndDrag={handleScrollEnd}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      style={style}
    >
      {pages.map((page, i) => (
        <View key={i} style={{ width: width || '100%', flex: 1 }}>{page}</View>
      ))}
    </ScrollView>
  );
});

export default Pager;
