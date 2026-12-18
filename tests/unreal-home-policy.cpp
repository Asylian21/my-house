#include "../unreal/BreziTwin/Source/BreziTwin/BreziHomePolicy.h"
#include <initializer_list>
#include <cmath>
#include <cstdio>
#include <cstdlib>

static int checks = 0;
static void check(bool valid)
{
    if (!valid) { std::fprintf(stderr,"Failed home behavior %d\n", checks+1); std::exit(1); }
    ++checks;
}

int main()
{
    using namespace BreziHomePolicy;
    check(Score(190*190,0,180,0,5) != Rejected);
    check(Score(191*191,0,180,0,5) == Rejected);
    check(Score(0,-216,180,0,5) == Rejected);
    check(Score(20,0,-1,0,5) == Rejected);
    check(Score(40,0,100,100,5) == Rejected);
    check(Score(70,0,100,20,5) < Score(70,0,100,70,5));
    check(Score(20,0,100,10,5) < Score(200,0,100,10,5));
    check(ValidLevel(0,false) && ValidLevel(1,false) && ValidLevel(-1,true));
    check(!ValidLevel(-1,false) && !ValidLevel(-.1,true));
    check(!ValidLevel(NAN,true) && !ValidLevel(INFINITY,true));
    check(!ValidLevel(1.001,true));
    check(NextBrightness(-1)==1 && NextBrightness(1)==.5f && NextBrightness(.5f)==0 && NextBrightness(0)==-1);
    check(TVChannel(0.f)==0);
    check(TVChannel(1.f)==1 && TVChannel(.9f)==1);
    check(TVChannel(.5f)==2 && TVChannel(.75f)==2);
    for (int fps : {24,30,60,120}) {
        float a = 0;
        for (int i=0; i<fps+2; ++i) {
            float b=Approach(a,1.f,1.f/fps);
            check(b>=a && b<=1 && Cubic(b)>=Cubic(a)-.00001f);
            a=b;
        }
        check(a==1 && Cubic(a)==1);
        for (int i=0; i<fps+2; ++i) {
            float b=Approach(a,0.f,1.f/fps);
            check(b<=a && b>=0 && Cubic(b)<=Cubic(a)+.00001f);
            a=b;
        }
        check(a==0 && Cubic(a)==0);
    }
    check(Approach(.49f,.5f,.2f)==.5f && Approach(.52f,.5f,.3f)==.5f);
    std::printf("Passed %d home behavior checks\n", checks);
}
