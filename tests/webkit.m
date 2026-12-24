#import <Cocoa/Cocoa.h>
#import <WebKit/WebKit.h>

static WKWebView *browser;
static NSPanel *surface;
static NSString *folder;
// Only observe labels and native events. No game state, RAF, lifecycle or storage overrides.
static NSString *observeOverlay = @"(()=>{window.errors=[]; addEventListener('error',e=>errors.push(e.message));"
"addEventListener('unhandledrejection',e=>errors.push(String(e.reason)));"
"window.labels={};window.presses=[];window.wheels=[];window.images=0;"
"const p=CanvasRenderingContext2D.prototype,draw=p.fillText,clear=p.clearRect;"
"p.fillText=function(t,x,y,...args){labels[String(t)]=[x,y];return draw.call(this,t,x,y,...args)};"
"p.clearRect=function(...a){labels={};images++;return clear.apply(this,a)};"
"addEventListener('pointerup',e=>presses.push([e.isTrusted,e.button,e.clientX,e.clientY]));"
"addEventListener('wheel',e=>wheels.push([e.isTrusted,e.deltaX,e.deltaY,e.defaultPrevented,e.clientX,e.clientY]),{passive:true});"
"})()";

static void later(double seconds, dispatch_block_t action) {
    dispatch_after(dispatch_time(DISPATCH_TIME_NOW, (int64_t)(seconds*NSEC_PER_SEC)),dispatch_get_main_queue(), action);
}
static void stateWhen(NSString *name, NSString *label, void (^next)(NSDictionary *)) {
    // Input goes through WebKit's event queue. Wait for the requested label, never repeat the input.
    NSString *script = @"const stop=performance.now()+1800;"
        "while (expected && !labels[expected] && performance.now()<stop) await new Promise(requestAnimationFrame);"
        "return JSON.stringify({visible:!document.hidden, viewport:[innerWidth,innerHeight], dpr:devicePixelRatio, labels, presses, wheels, images, errors, hash:location.hash, webgl:document.querySelector('canvas')?.getContext('webgl2')?.getError(),userAgent:navigator.userAgent})";
    [browser callAsyncJavaScript:script arguments:@{@"expected":label} inFrame:nil inContentWorld:WKContentWorld.pageWorld completionHandler:^(id value, NSError *error) {
        if (error) {NSLog(@"%@",error); exit(1);}
        printf("%s %s\n",name.UTF8String,[value UTF8String]);fflush(stdout);
        NSDictionary *data=[NSJSONSerialization JSONObjectWithData:[value dataUsingEncoding:NSUTF8StringEncoding] options:0 error:NULL];
        if (NSApp.isActive) exit(13);
        if([data[@"errors"] count] || ![data[@"visible"] boolValue] || !data[@"webgl"] || [data[@"webgl"] integerValue]) exit(2);
        next(data);
    }];
}
static void state(NSString *name, void (^next)(NSDictionary *)) {
    stateWhen(name, @"", next);
}
static void snapshot(NSString *name, dispatch_block_t next) {
    [browser takeSnapshotWithConfiguration:nil completionHandler:^(NSImage *image,NSError *error) {
        if (!image || error) {NSLog(@"%@",error);exit(3);}
        NSBitmapImageRep *bitmap=[NSBitmapImageRep imageRepWithData:image.TIFFRepresentation];
        NSData *png=[bitmap representationUsingType:NSBitmapImageFileTypePNG properties:@{}];
        if (![png writeToFile:[folder stringByAppendingPathComponent:name] atomically:YES]) exit(4);
        next();
    }];
}
static void clickAt(NSArray *v) {
    if (!v) exit(5);
    NSPoint point=NSMakePoint([v[0] doubleValue],browser.frame.size.height-[v[1] doubleValue]);
    for (int i=0; i<2; i++) {
        NSEvent *event=[NSEvent mouseEventWithType:i?NSEventTypeLeftMouseUp:NSEventTypeLeftMouseDown
            location:point modifierFlags:0 timestamp:NSProcessInfo.processInfo.systemUptime
            windowNumber:surface.windowNumber context:nil eventNumber:i clickCount:1 pressure:i?0:1];
        [surface sendEvent:event];
    }
}
static void click(NSDictionary *d, NSString *key) {
    clickAt(d[@"labels"][key]);
}

// Deliver an event only to our private view. Never post to the system event queue.
static void scrollBy(int pixels) {
    CGEventRef raw=CGEventCreateScrollWheelEvent(NULL,kCGScrollEventUnitPixel,2,0,pixels);
    CGEventSetIntegerValueField(raw,kCGScrollWheelEventIsContinuous,1);
    CGEventSetIntegerValueField(raw,kCGScrollWheelEventPointDeltaAxis2,pixels);
    NSPoint at=[surface convertPointToScreen:NSMakePoint(190,380)];
    CGEventSetLocation(raw,CGPointMake(at.x,NSMaxY(NSScreen.screens.firstObject.frame)-at.y));
    NSEvent *event=[NSEvent eventWithCGEvent:raw];
    [browser scrollWheel:event];
    CFRelease(raw);
}

static void choose(double at, NSString *name, NSString *reward) {
    later(at,^{
        stateWhen(name,reward,^(NSDictionary *d){
            click(d,reward);
        });
    });
}

static void verify(void) {
    state(@"opening",^(NSDictionary *d){
        if(!d[@"labels"][@"1"] || !d[@"labels"][@"+1"] || !d[@"labels"][@"+99"])exit(6);
        snapshot(@"webkit-opening.png",^{
            click(d,@"+99");
            choose(7.1, @"supply", @"冲锋枪");
            choose(14, @"upgrade", @"伤害 ×2.5");
            choose(22, @"heavy", @"火箭筒");
            choose(23.5, @"beforeHazard", @"继续突围");
            later(26.9,^{
                stateWhen(@"hazard",@"人数 ÷2",^(NSDictionary *d){
                    NSDictionary *labels = d[@"labels"];
                    if(![d[@"hash"] isEqual:@"#detail"] || !labels[@"61"] ||
                       !labels[@"−25 人"] || !labels[@"人数 ÷2"])exit(18);
                    // The boss health bar can appear while both gates are still on the bridge.
                    for (NSString *label in labels) if ([label hasPrefix:@"剩"] || [label containsString:@"→"]) exit(18);
                    snapshot(@"webkit-hazard.png",^{
                        scrollBy(-350);
                        later(.79,^{
                            stateWhen(@"paid",@"61 → 36 人",^(NSDictionary *paid){
                                if(!paid[@"labels"][@"61 → 36 人"] || !paid[@"labels"][@"36"]) exit(19);
                                snapshot(@"webkit-loss.png",^{ clickAt(@[@39,@66]); });
                            });
                        });
                    });
                });
            });
            later(40.8,^{
                state(@"boss",^(NSDictionary *boss){
                    if (!boss[@"labels"][@"装甲巨人"]) exit(14);
                    snapshot(@"webkit-boss.png",^{});
                });
            });
            later(50.1,^{
                stateWhen(@"result",@"突围成功",^(NSDictionary *result){
                    if (!result[@"labels"][@"突围成功"]) exit(15);
                    for(NSArray *press in result[@"presses"]) if(![press[0] boolValue])exit(16);
                    snapshot(@"webkit-won.png",^{
                        click(result,@"再来一次");
                        later(.55,^{
                            stateWhen(@"reset",@"+99",^(NSDictionary *fresh){
                                if(!fresh[@"labels"][@"1"] || !fresh[@"labels"][@"+99"])exit(17);
                                click(fresh,@"继续突围");
                                later(.45,^{
                                    scrollBy(145);
                                    later(.85,^{
                                        stateWhen(@"wheelRight",@"100",^(NSDictionary *d){
                                            if(!d[@"labels"][@"100"] || [d[@"wheels"] count]!=2)exit(20);
                                            for(NSArray *wheel in d[@"wheels"]) {
                                                if(![wheel[0] boolValue] || ![wheel[3] boolValue])exit(21);
                                            }
                                            exit(0);
                                        });
                                    });
                                });
                            });
                        });
                    });
                });
            });
            later(1.6,^{
                state(@"army",^(NSDictionary *army){
                    if(!army[@"labels"][@"100"])exit(7);
                    snapshot(@"webkit-army.png",^{
                        click(army,@"继续突围");
                        later(.6,^{
                            state(@"detail",^(NSDictionary *detail){
                                if(!detail[@"labels"][@"100"] || ![detail[@"hash"] isEqual:@"#detail"])exit(8);
                                clickAt(@[@39,@66]);
                                later(.6,^{
                                    stateWhen(@"back",@"继续突围",^(NSDictionary *feed){
                                        if (!feed[@"labels"][@"100"] || !feed[@"labels"][@"继续突围"]) exit(12);
                                    });
                                });
                            });
                        });
                    });
                });
            });
        });
    });
}
int main(int argc, char *argv[]) {
    @autoreleasepool {
        if(argc!=3)return 10;
        [NSApplication sharedApplication];
        [NSApp setActivationPolicy:NSApplicationActivationPolicyAccessory];
        // Prevent App Nap from deferring the timed inputs while this hidden test is running.
        id activity = [NSProcessInfo.processInfo beginActivityWithOptions:NSActivityUserInitiatedAllowingIdleSystemSleep
            reason:@"Verify local WebKit game input timing"];
        folder=[NSString stringWithUTF8String:argv[2]];
        WKWebViewConfiguration *config=[WKWebViewConfiguration new];
        config.websiteDataStore=WKWebsiteDataStore.nonPersistentDataStore;
        config.preferences.inactiveSchedulingPolicy=WKInactiveSchedulingPolicyNone;
        [config.userContentController addUserScript:[[WKUserScript alloc] initWithSource:observeOverlay injectionTime:WKUserScriptInjectionTimeAtDocumentStart forMainFrameOnly:YES]];
        NSRect rect=NSMakeRect(0,0,390,844);
        browser=[[WKWebView alloc] initWithFrame:rect configuration:config];
        surface=[[NSPanel alloc] initWithContentRect:rect styleMask:NSWindowStyleMaskBorderless|NSWindowStyleMaskNonactivatingPanel backing:NSBackingStoreBuffered defer:NO];
        surface.hidesOnDeactivate=NO;
        surface.hasShadow=NO;
        surface.ignoresMouseEvents=YES;
        // The nonactivating panel stays behind other windows. Its entire content is invisible.
        surface.opaque=NO;
        surface.backgroundColor=NSColor.clearColor;
        NSView *hiddenSurface=[[NSView alloc] initWithFrame:rect];
        hiddenSurface.alphaValue=0;
        [hiddenSurface addSubview:browser];
        surface.contentView=hiddenSurface;
        [surface setFrameOrigin:NSMakePoint(10,40)];
        [surface orderBack:nil];
        NSURL *url=[NSURL fileURLWithPath:[NSString stringWithUTF8String:argv[1]]];
        [browser loadFileURL:url allowingReadAccessToURL:url];
        later(2.4,^{verify();});
        later(60,^{exit(9);});
        [NSApp run];
        [NSProcessInfo.processInfo endActivity:activity];
    }
    return 11;
}
